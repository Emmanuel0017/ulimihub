import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, PlatformAdminOnly } from '../auth/auth.decorators';
import { CreateAreaDto, ListAreasQueryDto, LookupQueryDto, SetBoundaryDto } from './dto';
import { GeographyService } from './geography.service';

@ApiTags('geography')
@ApiBearerAuth()
@Controller('geography')
export class GeographyController {
  constructor(private readonly geo: GeographyService) {}

  @Get('areas')
  list(@Query() q: ListAreasQueryDto) {
    return this.geo.list(q);
  }

  @Get('lookup')
  lookup(@Query() q: LookupQueryDto) {
    return this.geo.lookup(q.lat, q.lng);
  }

  @Get('areas/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.geo.get(id);
  }

  @PlatformAdminOnly()
  @Post('areas')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAreaDto, @Req() req: Request) {
    return this.geo.create(user, dto, req.ip);
  }

  @PlatformAdminOnly()
  @Put('areas/:id/boundary')
  setBoundary(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetBoundaryDto,
    @Req() req: Request,
  ) {
    return this.geo.setBoundary(user, id, dto.geojson, req.ip);
  }
}