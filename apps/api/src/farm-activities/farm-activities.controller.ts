import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { TenantContext } from '../auth/auth.types';
import { OrgAccess, Tenant } from '../auth/decorators';
import { VoidRecordDto } from '../common/void-record.dto';
import { CreateActivityDto, ListActivitiesQueryDto } from './dto';
import { FarmActivitiesService } from './farm-activities.service';

@ApiTags('farm-activities')
@ApiBearerAuth()
@ApiSecurity('org')
@OrgAccess({ from: 'header' })
@Controller()
export class FarmActivitiesController {
  constructor(private readonly activities: FarmActivitiesService) {}

  @Post('farm-activities')
  create(@Tenant() t: TenantContext, @Body() dto: CreateActivityDto, @Req() req: Request) {
    return this.activities.create(t, dto, req.ip);
  }

  @Get('farms/:id/activities')
  list(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) farmId: string,
    @Query() q: ListActivitiesQueryDto,
  ) {
    return this.activities.list(t, farmId, q);
  }

  @HttpCode(200)
  @Post('farm-activities/:id/void')
  void(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidRecordDto,
    @Req() req: Request,
  ) {
    return this.activities.void(t, id, dto, req.ip);
  }
}