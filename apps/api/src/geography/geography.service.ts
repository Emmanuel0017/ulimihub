import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { GeographicLevel, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAreaDto, ListAreasQueryDto } from './dto';

const PARENT_LEVEL: Record<GeographicLevel, GeographicLevel | null> = {
  REGION: null,
  DISTRICT: 'REGION',
  TRADITIONAL_AUTHORITY: 'DISTRICT',
};

export interface LocationInput {
  districtId?: string | null;
  taAreaId?: string | null;
  lat?: number;
  lng?: number;
}

@Injectable()
export class GeographyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(q: ListAreasQueryDto) {
    return this.prisma.geographicArea.findMany({
      where: {
        level: q.level,
        parentId: q.parentId,
        ...(q.q ? { name: { contains: q.q, mode: 'insensitive' as const } } : {}),
      },
      select: { id: true, level: true, code: true, name: true, parentId: true },
      orderBy: { name: 'asc' },
      take: q.limit,
      skip: q.offset,
    });
  }

  async get(id: string) {
    const area = await this.prisma.geographicArea.findUnique({
      where: { id },
      select: { id: true, level: true, code: true, name: true, parentId: true, version: true },
    });
    if (!area) throw new NotFoundException('Area not found');
    return area;
  }

  /** Which areas contain this point? Empty until boundaries are loaded. */
  lookup(lat: number, lng: number) {
    return this.prisma.$queryRaw<{ id: string; level: GeographicLevel; code: string; name: string }[]>`
      SELECT id::text AS id, level, code, name
      FROM geographic_areas
      WHERE boundary IS NOT NULL
        AND ST_Covers(boundary, ST_SetSRID(ST_MakePoint(${lng}::float8, ${lat}::float8), 4326))
      ORDER BY level`;
  }

  async create(user: AuthUser, dto: CreateAreaDto, ip?: string) {
    const expectedParent = PARENT_LEVEL[dto.level];
    if (expectedParent && !dto.parentId) {
      throw new BadRequestException(`${dto.level} requires a ${expectedParent} parent`);
    }
    if (!expectedParent && dto.parentId) {
      throw new BadRequestException('A REGION cannot have a parent');
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.parentId) {
        const parent = await tx.geographicArea.findUnique({ where: { id: dto.parentId } });
        if (!parent || parent.level !== expectedParent) {
          throw new BadRequestException(`Parent must be a ${expectedParent}`);
        }
      }
      const area = await tx.geographicArea.create({
        data: { level: dto.level, code: dto.code, name: dto.name.trim(), parentId: dto.parentId },
        select: { id: true, level: true, code: true, name: true, parentId: true },
      });
      await this.audit.recordTx(tx, {
        actorUserId: user.id,
        action: 'geography.area_create',
        entityType: 'geographic_area',
        entityId: area.id,
        metadata: { code: area.code, level: area.level },
        ipAddress: ip,
      });
      return area;
    });
  }

  async setBoundary(user: AuthUser, id: string, geojson: Record<string, unknown>, ip?: string) {
    const json = JSON.stringify(geojson);
    return this.prisma.$transaction(async (tx) => {
      const exists = await tx.geographicArea.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw new NotFoundException('Area not found');

      try {
        await tx.$executeRaw`
          UPDATE geographic_areas
          SET boundary = ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(${json}::text), 4326)),
              version = version + 1, updated_at = now()
          WHERE id = ${id}::uuid`;
      } catch {
        throw new BadRequestException('Invalid GeoJSON (expected a Polygon or MultiPolygon)');
      }
      const [row] = await tx.$queryRaw<{ valid: boolean }[]>`
        SELECT ST_IsValid(boundary) AS valid FROM geographic_areas WHERE id = ${id}::uuid`;
      if (!row?.valid) {
        throw new BadRequestException('Boundary is not a valid geometry (self-intersections?)');
      }
      await this.audit.recordTx(tx, {
        actorUserId: user.id,
        action: 'geography.boundary_set',
        entityType: 'geographic_area',
        entityId: id,
        ipAddress: ip,
      });
      return { id, boundary: 'updated' };
    });
  }

  /**
   * Validates district/TA ids and, if neither is given but coordinates are,
   * derives the district from loaded boundaries (best effort).
   */
  async resolve(
    tx: Prisma.TransactionClient,
    i: LocationInput,
  ): Promise<{ districtId: string | null; taAreaId: string | null }> {
    let districtId = i.districtId ?? null;
    const taAreaId = i.taAreaId ?? null;

    if (taAreaId) {
      const ta = await tx.geographicArea.findUnique({ where: { id: taAreaId } });
      if (!ta || ta.level !== 'TRADITIONAL_AUTHORITY') {
        throw new BadRequestException('Unknown traditional authority');
      }
      if (districtId && ta.parentId !== districtId) {
        throw new BadRequestException('Traditional authority is not in that district');
      }
      districtId = ta.parentId;
    }

    if (districtId) {
      const d = await tx.geographicArea.findUnique({ where: { id: districtId } });
      if (!d || d.level !== 'DISTRICT') throw new BadRequestException('Unknown district');
    } else if (i.lat != null && i.lng != null) {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id::text AS id FROM geographic_areas
        WHERE level = 'DISTRICT'::"GeographicLevel" AND boundary IS NOT NULL
          AND ST_Covers(boundary, ST_SetSRID(ST_MakePoint(${i.lng}::float8, ${i.lat}::float8), 4326))
        LIMIT 1`;
      districtId = rows[0]?.id ?? null;
    }
    return { districtId, taAreaId };
  }
}