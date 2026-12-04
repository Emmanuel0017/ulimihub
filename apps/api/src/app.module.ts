import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validateEnv } from './common/env';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';
import { HealthModule } from './health/health.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { OrganisationsModule } from './organisations/organisations.module';
import { MembershipsModule } from './memberships/memberships.module';
import { GeographyModule } from './geography/geography.module';
import { CropCatalogueModule } from './crop-catalogue/crop-catalogue.module';
import { FarmsModule } from './farms/farms.module';
import { PlotsModule } from './plots/plots.module';
import { PlantingCyclesModule } from './planting-cycles/planting-cycles.module';
import { FarmActivitiesModule } from './farm-activities/farm-activities.module';
import { HarvestsModule } from './harvests/harvests.module';
import { ExpensesModule } from './expenses/expenses.module';
import { FarmReportsModule } from './farm-reports/farm-reports.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    StorageModule,
    HealthModule,
    AuditModule,
    AuthModule,
    UsersModule,
    OrganisationsModule,
    MembershipsModule,
    GeographyModule,
    CropCatalogueModule,
    FarmsModule,
    PlotsModule,
    PlantingCyclesModule,
    FarmActivitiesModule,
    HarvestsModule,
    ExpensesModule,
    FarmReportsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}