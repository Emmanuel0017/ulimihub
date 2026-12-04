import { FarmAccessLevel, FarmStatus } from '@prisma/client';
import { OmitType, PartialType } from '@nestjs/swagger';
import {
  IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength,
} from 'class-validator';
import { PageQueryDto } from '../common/page-query.dto';

export class CreateFarmDto {
  /** Optional client-generated UUID (offline creation). */
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(1_000_000)
  areaHectares?: number;

  @IsOptional()
  @IsUUID()
  districtId?: string;

  @IsOptional()
  @IsUUID()
  taAreaId?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;
}

export class UpdateFarmDto extends PartialType(OmitType(CreateFarmDto, ['id'] as const)) {
  @IsOptional()
  @IsEnum(FarmStatus)
  status?: FarmStatus;

  /** Version the client last saw; mismatch returns 409. */
  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;
}

export class ListFarmsQueryDto extends PageQueryDto {
  @IsOptional()
  @IsUUID()
  districtId?: string;
}

export class GrantFarmAccessDto {
  @IsUUID()
  userId: string;

  @IsEnum(FarmAccessLevel)
  level: FarmAccessLevel;
}