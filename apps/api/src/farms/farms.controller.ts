import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Request } from 'express';
import { TenantContext } from '../auth/auth.types';
import { OrgAccess, Tenant } from '../auth/auth.decorators';
import { CreateFarmDto, GrantFarmAccessDto, ListFarmsQueryDto, UpdateFarmDto } from './dto';
import { FarmsService } from './farms.service';

@ApiTags('farms')
@ApiBearerAuth()
@ApiSecurity('org')
@OrgAccess({ from: 'header' })
@Controller('farms')
export class FarmsController {
  constructor(private readonly farms: FarmsService) {}

  @Get()
  list(@Tenant() t: TenantContext, @Query() q: ListFarmsQueryDto) {
    return this.farms.list(t, q);
  }

  @OrgAccess({ from: 'header', roles: [Role.ORG_ADMIN, Role.FARM_MANAGER, Role.FARMER] })
  @Post()
  create(@Tenant() t: TenantContext, @Body() dto: CreateFarmDto, @Req() req: Request) {
    return this.farms.create(t, dto, req.ip);
  }

  @Get(':id')
  get(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.farms.get(t, id);
  }

  @Patch(':id')
  update(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFarmDto,
    @Req() req: Request,
  ) {
    return this.farms.update(t, id, dto, req.ip);
  }

  @Get(':id/access')
  listAccess(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.farms.listAccess(t, id);
  }

  @Put(':id/access')
  grantAccess(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GrantFarmAccessDto,
    @Req() req: Request,
  ) {
    return this.farms.grantAccess(t, id, dto, req.ip);
  }

  @HttpCode(204)
  @Delete(':id/access/:userId')
  async revokeAccess(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Req() req: Request,
  ) {
    await this.farms.revokeAccess(t, id, userId, req.ip);
  }
}