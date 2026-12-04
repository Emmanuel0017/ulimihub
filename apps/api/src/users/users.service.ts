import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        status: true,
        isPlatformAdmin: true,
        createdAt: true,
      },
    });
    if (!user) throw new NotFoundException();

    const memberships = await this.prisma.withContext({ userId }, (tx) =>
      tx.membership.findMany({
        where: { userId, status: 'ACTIVE' },
        select: {
          id: true,
          role: true,
          organisation: { select: { id: true, name: true, type: true, status: true } },
        },
      }),
    );
    return { ...user, memberships };
  }
}