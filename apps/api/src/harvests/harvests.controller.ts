import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { TenantContext } from '../auth/auth.types';
import { OrgAccess, Tenant } from '../auth/decorators';
import { VoidRecordDto } from '../common/void-record.dto';
import { CreateHarvestDto, ListHarvestsQueryDto } from './dto';
import { HarvestsService } from './harvests.service';

@ApiTags('harvests')
@ApiBearerAuth()
@ApiSecurity('org')
@OrgAccess({ from: 'header' })
@Controller()
export class HarvestsController {
  constructor(private readonly harvests: HarvestsService) {}

  @Post('harvests')
  create(@Tenant() t: TenantContext, @Body() dto: CreateHarvestDto, @Req() req: Request) {
    return this.harvests.create(t, dto, req.ip);
  }

  @Get('farms/:id/harvests')
  list(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) farmId: string,
    @Query() q: ListHarvestsQueryDto,
  ) {
    return this.harvests.list(t, farmId, q);
  }

  @HttpCode(200)
  @Post('harvests/:id/void')
  void(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidRecordDto,
    @Req() req: Request,
  ) {
    return this.harvests.void(t, id, dto, req.ip);
  }
}