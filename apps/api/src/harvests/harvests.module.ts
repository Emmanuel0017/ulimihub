import { Module } from '@nestjs/common';
import { FarmsModule } from '../farms/farms.module';
import { HarvestsController } from './harvests.controller';
import { HarvestsService } from './harvests.service';

@Module({
  imports: [FarmsModule],
  controllers: [HarvestsController],
  providers: [HarvestsService],
})
export class HarvestsModule {}