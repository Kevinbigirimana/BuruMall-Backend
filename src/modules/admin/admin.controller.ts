import {
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { AuditAction, Role } from '@prisma/client';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.FINANCE_ADMIN, Role.SUPPORT_AGENT, Role.LOGISTICS_MANAGER)
  @ApiOperation({ summary: 'Get dashboard stats' })
  async getDashboard() {
    const data = await this.adminService.getDashboardStats();
    return { success: true, data };
  }

  @Get('pending-actions')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.CONTENT_MODERATOR)
  @ApiOperation({ summary: 'Get items requiring admin action' })
  async getPendingActions() {
    const data = await this.adminService.getPendingActions();
    return { success: true, data };
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Get audit logs' })
  @ApiQuery({ name: 'entity', required: false })
  @ApiQuery({ name: 'action', required: false, enum: AuditAction })
  @ApiQuery({ name: 'actor', required: false })
  async getAuditLogs(
    @Query() pagination: PaginationDto,
    @Query('entity') entity?: string,
    @Query('action') action?: AuditAction,
    @Query('actor') actor?: string,
  ) {
    const data = await this.adminService.getAuditLogs(pagination, { entity, action, actor });
    return { success: true, data };
  }

  @Get('reports/revenue')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.FINANCE_ADMIN)
  @ApiOperation({ summary: 'Revenue report for a date range' })
  @ApiQuery({ name: 'from', example: '2026-01-01' })
  @ApiQuery({ name: 'to', example: '2026-12-31' })
  async getRevenueReport(
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const data = await this.adminService.getRevenueReport(from, to);
    return { success: true, data };
  }
}
