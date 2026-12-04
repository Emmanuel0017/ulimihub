import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, PlatformAdminOnly } from '../auth/auth.decorators';
import { CreateOrganisationDto, SetOrganisationStatusDto } from './dto';
import { OrganisationsService } from './organisations.service';

@ApiTags('organisations')
@ApiBearerAuth()
@Controller('organisations')
export class OrganisationsController {
  constructor(private readonly orgs: OrganisationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.orgs.list(user);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrganisationDto, @Req() req: Request) {
    return this.orgs.create(user, dto, req.ip);
  }

  /** Approval / suspension. Audited like everything a platform admin does. */
  @PlatformAdminOnly()
  @Patch(':id/status')
  setStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetOrganisationStatusDto,
    @Req() req: Request,
  ) {
    return this.orgs.setStatus(user, id, dto, req.ip);
  }
}