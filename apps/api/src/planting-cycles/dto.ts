import { PlantingCycleStatus } from '@prisma/client';
import {
  IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min,
} from 'class-validator';
import { PageQueryDto } from '../common/page-query.dto';

const SEASON = /^\d{4}(\/\d{2})?$/;

export class CreatePlantingCycleDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsUUID()
  plotId: string;

  @IsUUID()
  cropId: string;

  @Matches(SEASON, { message: 'season must look like 2026 or 2026/27' })
  season: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  variety?: string;

  @IsOptional()
  @IsDateString()
  plannedPlantingDate?: string;

  @IsOptional()
  @IsDateString()
  expectedHarvestDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.001)
  @Max(1_000_000)
  areaPlantedHa?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class TransitionCycleDto {
  @IsEnum(PlantingCycleStatus)
  to: PlantingCycleStatus;

  /** Planting date (to ACTIVE) or end date (to HARVESTED/ABANDONED). Defaults to today. */
  @IsOptional()
  @IsDateString()
  date?: string;
}

export class ListCyclesQueryDto extends PageQueryDto {
  @IsOptional()
  @IsUUID()
  farmId?: string;

  @IsOptional()
  @IsUUID()
  plotId?: string;

  @IsOptional()
  @Matches(SEASON)
  season?: string;

  @IsOptional()
  @IsEnum(PlantingCycleStatus)
  status?: PlantingCycleStatus;
}