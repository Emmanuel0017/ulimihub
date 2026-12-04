import { MembershipStatus, Role } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { NormalizeEmail } from '../common/transforms';

export class CreateInvitationDto {
  @NormalizeEmail()
  @IsEmail()
  email: string;

  @IsEnum(Role)
  role: Role;
}

export class UpdateMembershipDto {
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @IsOptional()
  @IsEnum(MembershipStatus)
  status?: MembershipStatus;
}

export class AcceptInvitationDto {
  @IsString()
  @MinLength(20)
  token: string;
}