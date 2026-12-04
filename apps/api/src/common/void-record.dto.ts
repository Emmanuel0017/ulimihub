import { IsString, MaxLength, MinLength } from 'class-validator';

export class VoidRecordDto {
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason: string;
}