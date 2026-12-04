import { PlotStatus } from '@prisma/client';
import { OmitType, PartialType } from '@nestjs/swagger';
import {
  IsBoolean, IsEnum, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength,
} from 'class-validator';

export class CreatePlotDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;

  /** If omitted and a boundary is given, the area is computed from the polygon. */
  @IsOptional()
  @IsNumber()
  @Min(0.001)
  @Max(1_000_000)
  areaHectares?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  soilType?: string;

  @IsOptional()
  @IsBoolean()
  irrigated?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  /** GeoJSON Polygon, WGS84 [lng, lat]. */
  @IsOptional()
  @IsObject()
  boundary?: Record<string, unknown>;
}

export class UpdatePlotDto extends PartialType(OmitType(CreatePlotDto, ['id'] as const)) {
  @IsOptional()
  @IsEnum(PlotStatus)
  status?: PlotStatus;

  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;
}