import { Module } from '@nestjs/common';
import { FarmsModule } from '../farms/farms.module';
import { FarmReportsController } from './farm-reports.controller';
import { FarmReportsService } from './farm-reports.service';

@Module({
  imports: [FarmsModule],
  controllers: [FarmReportsController],
  providers: [FarmReportsService],
})
export class FarmReportsModule {}