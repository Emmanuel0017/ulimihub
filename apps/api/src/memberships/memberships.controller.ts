import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { Request } from 'express';
import { AuthUser, TenantContext } from '../auth/auth.types';
import { CurrentUser, OrgAccess, Tenant } from '../auth/auth.decorators';
import { PageQueryDto } from '../common/page-query.dto';
import { AcceptInvitationDto, CreateInvitationDto, UpdateMembershipDto } from './dto';
import { MembershipsService } from './memberships.service';

@ApiTags('memberships')
@ApiBearerAuth()
@Controller()
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @OrgAccess({ from: 'param', roles: [Role.ORG_ADMIN, Role.PROGRAM_MANAGER] })
  @Get('organisations/:id/members')
  members(@Tenant() t: TenantContext, @Query() q: PageQueryDto) {
    return this.memberships.listMembers(t, q);
  }

  @OrgAccess({ from: 'param', roles: [Role.ORG_ADMIN] })
  @Post('organisations/:id/invitations')
  invite(@Tenant() t: TenantContext, @Body() dto: CreateInvitationDto, @Req() req: Request) {
    return this.memberships.invite(t, dto, req.ip);
  }

  /** Needs the X-Organisation-Id header: the membership id alone doesn't say which org to check. */
  @OrgAccess({ from: 'header', roles: [Role.ORG_ADMIN] })
  @Patch('memberships/:id')
  update(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMembershipDto,
    @Req() req: Request,
  ) {
    return this.memberships.update(t, id, dto, req.ip);
  }

  /** The logged-in user must have the same email the invitation was issued to. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('invitations/accept')
  accept(@CurrentUser() user: AuthUser, @Body() dto: AcceptInvitationDto, @Req() req: Request) {
    return this.memberships.accept(user.id, dto.token, req.ip);
  }
}