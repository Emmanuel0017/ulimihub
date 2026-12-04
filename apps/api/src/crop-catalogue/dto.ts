import { CropCategory } from '@prisma/client';
import { PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PageQueryDto } from '../common/page-query.dto';

export class ListCropsQueryDto extends PageQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsEnum(CropCategory)
  category?: CropCategory;
}

export class CreateCropDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  scientificName?: string;

  @IsEnum(CropCategory)
  category: CropCategory;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  maturityDaysMin?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  maturityDaysMax?: number;
}

export class UpdateCropDto extends PartialType(CreateCropDto) {
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}