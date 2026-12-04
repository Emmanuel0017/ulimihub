import { Module } from '@nestjs/common';
import { CropCatalogueController } from './crop-catalogue.controller';
import { CropCatalogueService } from './crop-catalogue.service';

@Module({ controllers: [CropCatalogueController], providers: [CropCatalogueService] })
export class CropCatalogueModule {}