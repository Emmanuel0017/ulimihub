import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { TenantContext } from '../auth/auth.types';
import { OrgAccess, Tenant } from '../auth/decorators';
import { VoidRecordDto } from '../common/void-record.dto';
import { CreateExpenseDto, ListExpensesQueryDto } from './dto';
import { ExpensesService } from './expenses.service';

@ApiTags('expenses')
@ApiBearerAuth()
@ApiSecurity('org')
@OrgAccess({ from: 'header' })
@Controller()
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Post('expenses')
  create(@Tenant() t: TenantContext, @Body() dto: CreateExpenseDto, @Req() req: Request) {
    return this.expenses.create(t, dto, req.ip);
  }

  @Get('farms/:id/expenses')
  list(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) farmId: string,
    @Query() q: ListExpensesQueryDto,
  ) {
    return this.expenses.list(t, farmId, q);
  }

  @HttpCode(200)
  @Post('expenses/:id/void')
  void(
    @Tenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidRecordDto,
    @Req() req: Request,
  ) {
    return this.expenses.void(t, id, dto, req.ip);
  }
}