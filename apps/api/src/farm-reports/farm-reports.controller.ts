import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { TenantContext } from '../auth/auth.types';
import { OrgAccess, Tenant } from '../auth/decorators';
import { ProductionQueryDto, ProfitabilityQueryDto } from './dto';
import { FarmReportsService } from './farm-reports.service';

@ApiTags('farm-reports')
@ApiBearerAuth()
@ApiSecurity('org')
@OrgAccess({ from: 'header' })
@Controller('farms')
export class FarmReportsController {
  constructor(private readonly reports: FarmReportsService) {}

  @Get(':id/production-summary')
  production(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ProductionQueryDto,
  ) {
    return this.reports.productionSummary(t, id, q);
  }

  @Get(':id/profitability')
  profitability(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ProfitabilityQueryDto,
  ) {
    return this.reports.profitability(t, id, q);
  }
}