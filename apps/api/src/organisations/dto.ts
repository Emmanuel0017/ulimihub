import { OrganisationStatus, OrganisationType } from '@prisma/client';
import { IsEnum, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateOrganisationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsEnum(OrganisationType)
  type: OrganisationType;
}

export class SetOrganisationStatusDto {
  @IsEnum(OrganisationStatus)
  status: OrganisationStatus;
}