import { Module } from '@nestjs/common';
import { GeographyModule } from '../geography/geography.module';
import { FarmAccessService } from './farm-access.service';
import { FarmRefsService } from './farm-refs.service';
import { FarmsController } from './farms.controller';
import { FarmsService } from './farms.service';

@Module({
  imports: [GeographyModule],
  controllers: [FarmsController],
  providers: [FarmsService, FarmAccessService, FarmRefsService],
  exports: [FarmAccessService, FarmRefsService],
})
export class FarmsModule {}