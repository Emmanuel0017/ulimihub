import { Module } from '@nestjs/common';
import { FarmsModule } from '../farms/farms.module';
import { PlantingCyclesController } from './planting-cycles.controller';
import { PlantingCyclesService } from './planting-cycles.service';

@Module({
  imports: [FarmsModule],
  controllers: [PlantingCyclesController],
  providers: [PlantingCyclesService],
})
export class PlantingCyclesModule {}