import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { TenantContext } from '../auth/auth.types';
import { OrgAccess, Tenant } from '../auth/auth.decorators';
import { CreatePlantingCycleDto, ListCyclesQueryDto, TransitionCycleDto } from './dto';
import { PlantingCyclesService } from './planting-cycles.service';

@ApiTags('planting-cycles')
@ApiBearerAuth()
@ApiSecurity('org')
@OrgAccess({ from: 'header' })
@Controller('planting-cycles')
export class PlantingCyclesController {
  constructor(private readonly cycles: PlantingCyclesService) {}

  @Get()
  list(@Tenant() t: TenantContext, @Query() q: ListCyclesQueryDto) {
    return this.cycles.list(t, q);
  }

  @Post()
  create(@Tenant() t: TenantContext, @Body() dto: CreatePlantingCycleDto, @Req() req: Request) {
    return this.cycles.create(t, dto, req.ip);
  }

  @Patch(':id/status')
  transition(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionCycleDto,
    @Req() req: Request,
  ) {
    return this.cycles.transition(t, id, dto, req.ip);
  }
}