import { GeographicLevel } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PageQueryDto } from '../common/page-query.dto';

export class ListAreasQueryDto extends PageQueryDto {
  @IsOptional()
  @IsEnum(GeographicLevel)
  level?: GeographicLevel;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class LookupQueryDto {
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng: number;
}

export class CreateAreaDto {
  @IsEnum(GeographicLevel)
  level: GeographicLevel;

  @IsString()
  @Matches(/^[a-z0-9-]{3,60}$/, { message: 'code must be lowercase letters, digits and dashes, e.g. mw-lilongwe-ta-kabudula' })
  code: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;
}

export class SetBoundaryDto {
  /** GeoJSON geometry (Polygon or MultiPolygon), WGS84 lon/lat. */
  @IsObject()
  geojson: Record<string, unknown>;
}