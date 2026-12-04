import { Currency } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean, IsDateString, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min,
} from 'class-validator';
import { PageQueryDto } from '../common/page-query.dto';

export class CreateHarvestDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsUUID()
  plantingCycleId: string;

  @IsDateString()
  harvestDate: string;

  /** Always kilograms, so yields are comparable across plots and seasons. */
  @IsNumber()
  @Min(0.01)
  @Max(100_000_000)
  quantityKg: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  grade?: string;

  /** Sale proceeds at harvest. Requires MANAGE access on the farm. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999_999)
  revenueAmount?: number;

  @IsOptional()
  @IsEnum(Currency)
  currency?: Currency;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class ListHarvestsQueryDto extends PageQueryDto {
  @IsOptional()
  @IsUUID()
  plantingCycleId?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeVoided?: boolean;
}