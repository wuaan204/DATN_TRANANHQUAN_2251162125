// ============================================================
// RescheduleRequestsController - Route gốc: /api/reschedule-requests
// CLIENT gửi yêu cầu, PT duyệt / từ chối
// ============================================================
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { RequestWithUser } from '../auth/auth.types';
import { CreateRescheduleRequestDto } from './dto/create-reschedule-request.dto';
import { ResolveRescheduleRequestDto } from './dto/resolve-reschedule-request.dto';
import { RejectRescheduleRequestDto } from './dto/reject-reschedule-request.dto';
import { RescheduleRequestsService } from './reschedule-requests.service';

// Mọi route đều phải đăng nhập; quyền cụ thể khai báo bằng @Roles
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('reschedule-requests')
export class RescheduleRequestsController {
  constructor(
    private readonly rescheduleRequestsService: RescheduleRequestsService,
  ) {}

  // POST /api/reschedule-requests - chỉ học viên gửi yêu cầu
  @Roles('CLIENT')
  @Post()
  create(
    @Req() req: RequestWithUser,
    @Body() dto: CreateRescheduleRequestDto,
  ) {
    return this.rescheduleRequestsService.create(req.user, dto);
  }

  // GET /api/reschedule-requests - PT thấy tất cả, CLIENT thấy của mình
  @Get()
  findAll(@Req() req: RequestWithUser) {
    return this.rescheduleRequestsService.findAll(req.user);
  }

  // PATCH /api/reschedule-requests/:id/approve - PT duyệt (transaction)
  @Roles('PT')
  @Patch(':id/approve')
  approve(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolveRescheduleRequestDto,
  ) {
    return this.rescheduleRequestsService.approve(id, dto);
  }

  // PATCH /api/reschedule-requests/:id/reject - PT từ chối kèm ghi chú
  @Roles('PT')
  @Patch(':id/reject')
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectRescheduleRequestDto,
  ) {
    return this.rescheduleRequestsService.reject(id, dto);
  }
}
