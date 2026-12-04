import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { TenantContext } from '../auth/auth.types';
import { OrgAccess, Tenant } from '../auth/auth.decorators';
import { PageQueryDto } from '../common/page-query.dto';
import { CreatePlotDto, UpdatePlotDto } from './dto';
import { PlotsService } from './plots.service';

@ApiTags('plots')
@ApiBearerAuth()
@ApiSecurity('org')
@OrgAccess({ from: 'header' })
@Controller()
export class PlotsController {
  constructor(private readonly plots: PlotsService) {}

  @Get('farms/:id/plots')
  list(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) farmId: string,
    @Query() q: PageQueryDto,
  ) {
    return this.plots.list(t, farmId, q);
  }

  @Post('farms/:id/plots')
  create(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) farmId: string,
    @Body() dto: CreatePlotDto,
    @Req() req: Request,
  ) {
    return this.plots.create(t, farmId, dto, req.ip);
  }

  @Patch('plots/:id')
  update(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlotDto,
    @Req() req: Request,
  ) {
    return this.plots.update(t, id, dto, req.ip);
  }
}