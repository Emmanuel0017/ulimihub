import { ActivityType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean, IsDateString, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min,
} from 'class-validator';
import { PageQueryDto } from '../common/page-query.dto';

export class CreateActivityDto {
  /** Optional client-generated UUID (offline creation); resending the same id is safe. */
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsUUID()
  farmId: string;

  @IsOptional()
  @IsUUID()
  plotId?: string;

  @IsOptional()
  @IsUUID()
  plantingCycleId?: string;

  @IsEnum(ActivityType)
  type: ActivityType;

  @IsDateString()
  activityDate: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  /** Input applied (seed variety, fertiliser, chemical). Linked to inventory in a later phase. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  inputName?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  quantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  unit?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1000)
  laborHours?: number;

  @IsOptional()
  @IsUUID()
  performedByUserId?: string;
}

export class ListActivitiesQueryDto extends PageQueryDto {
  @IsOptional()
  @IsUUID()
  plotId?: string;

  @IsOptional()
  @IsUUID()
  plantingCycleId?: string;

  @IsOptional()
  @IsEnum(ActivityType)
  type?: ActivityType;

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