// ============================================================
// DashboardController - Route gốc: /api/dashboard
// ============================================================
import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { DashboardService } from './dashboard.service';

// Dashboard tổng hợp toàn bộ học viên -> chỉ PT được xem
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PT')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  // GET /api/dashboard - toàn bộ số liệu tổng quan trong 1 request
  @Get()
  getSummary() {
    return this.dashboardService.getSummary();
  }
}
