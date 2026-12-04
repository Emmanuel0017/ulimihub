import { IsDateString, IsOptional, IsUUID, Matches } from 'class-validator';

export class ProductionQueryDto {
  @IsOptional()
  @Matches(/^\d{4}(\/\d{2})?$/, { message: 'season must look like 2026 or 2026/27' })
  season?: string;

  @IsOptional()
  @IsUUID()
  cropId?: string;
}

export class ProfitabilityQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}