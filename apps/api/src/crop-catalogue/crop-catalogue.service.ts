import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCropDto, ListCropsQueryDto, UpdateCropDto } from './dto';

@Injectable()
export class CropCatalogueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(q: ListCropsQueryDto) {
    return this.prisma.crop.findMany({
      where: {
        active: true,
        category: q.category,
        ...(q.q ? { name: { contains: q.q, mode: 'insensitive' as const } } : {}),
      },
      orderBy: { name: 'asc' },
      take: q.limit,
      skip: q.offset,
    });
  }

  async get(id: string) {
    const crop = await this.prisma.crop.findUnique({ where: { id } });
    if (!crop) throw new NotFoundException('Crop not found');
    return crop;
  }

  async create(user: AuthUser, dto: CreateCropDto, ip?: string) {
    this.checkRange(dto.maturityDaysMin, dto.maturityDaysMax);
    return this.prisma.$transaction(async (tx) => {
      const crop = await tx.crop.create({
        data: { ...dto, name: dto.name.trim() },
      });
      await this.audit.recordTx(tx, {
        actorUserId: user.id,
        action: 'crop.create',
        entityType: 'crop',
        entityId: crop.id,
        metadata: { name: crop.name },
        ipAddress: ip,
      });
      return crop;
    });
  }

  async update(user: AuthUser, id: string, dto: UpdateCropDto, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.crop.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('Crop not found');
      this.checkRange(
        dto.maturityDaysMin ?? current.maturityDaysMin ?? undefined,
        dto.maturityDaysMax ?? current.maturityDaysMax ?? undefined,
      );
      const crop = await tx.crop.update({
        where: { id },
        data: { ...dto, name: dto.name?.trim(), version: { increment: 1 } },
      });
      await this.audit.recordTx(tx, {
        actorUserId: user.id,
        action: 'crop.update',
        entityType: 'crop',
        entityId: id,
        metadata: { fields: Object.keys(dto) },
        ipAddress: ip,
      });
      return crop;
    });
  }

  private checkRange(min?: number, max?: number) {
    if (min != null && max != null && min > max) {
      throw new BadRequestException('maturityDaysMin cannot exceed maturityDaysMax');
    }
  }
}