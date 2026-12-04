import { Currency, ExpenseCategory } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean, IsDateString, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min,
} from 'class-validator';
import { PageQueryDto } from '../common/page-query.dto';

export class CreateExpenseDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsUUID()
  farmId: string;

  /** Leave plot and cycle empty for farm-level overheads (rent, equipment). */
  @IsOptional()
  @IsUUID()
  plotId?: string;

  @IsOptional()
  @IsUUID()
  plantingCycleId?: string;

  @IsEnum(ExpenseCategory)
  category: ExpenseCategory;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(999_999_999_999)
  amount: number;

  @IsOptional()
  @IsEnum(Currency)
  currency?: Currency;

  @IsDateString()
  expenseDate: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class ListExpensesQueryDto extends PageQueryDto {
  @IsOptional()
  @IsUUID()
  plotId?: string;

  @IsOptional()
  @IsUUID()
  plantingCycleId?: string;

  @IsOptional()
  @IsEnum(ExpenseCategory)
  category?: ExpenseCategory;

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