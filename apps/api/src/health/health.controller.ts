import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { Public } from 'src/auth/auth.decorators';

@Public()
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Liveness: process is up. */
  @Get()
  live() {
    return { status: 'ok', time: new Date().toISOString() };
  }

  /** Readiness: database reachable and PostGIS available. */
  @Get('ready')
  async ready() {
    try {
      const rows = await this.prisma.$queryRaw<{ postgis: string }[]>`SELECT postgis_version() AS postgis`;
      return { status: 'ok', postgis: rows[0]?.postgis };
    } catch (e) {
      throw new ServiceUnavailableException({ status: 'down', error: (e as Error).message });
    }
  }
}
