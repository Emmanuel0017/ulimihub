import { Module } from '@nestjs/common';
import { GeographyModule } from '../geography/geography.module';
import { FarmAccessService } from './farm-access.service';
import { FarmsController } from './farms.controller';
import { FarmsService } from './farms.service';

@Module({
  imports: [GeographyModule],
  controllers: [FarmsController],
  providers: [FarmsService, FarmAccessService],
  exports: [FarmAccessService],
})
export class FarmsModule {}