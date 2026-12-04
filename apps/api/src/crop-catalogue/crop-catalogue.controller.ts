import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, PlatformAdminOnly } from '../auth/auth.decorators';
import { CropCatalogueService } from './crop-catalogue.service';
import { CreateCropDto, ListCropsQueryDto, UpdateCropDto } from './dto';

@ApiTags('crops')
@ApiBearerAuth()
@Controller('crops')
export class CropCatalogueController {
  constructor(private readonly crops: CropCatalogueService) {}

  @Get()
  list(@Query() q: ListCropsQueryDto) {
    return this.crops.list(q);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.crops.get(id);
  }

  @PlatformAdminOnly()
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCropDto, @Req() req: Request) {
    return this.crops.create(user, dto, req.ip);
  }

  @PlatformAdminOnly()
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCropDto,
    @Req() req: Request,
  ) {
    return this.crops.update(user, id, dto, req.ip);
  }
}