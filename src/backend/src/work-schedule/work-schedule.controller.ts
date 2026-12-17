// ============================================================
// WorkScheduleController - Route gốc: /api/work-schedule
// PT quản lý giờ làm + ngày nghỉ; học viên xem khung giờ qua /sessions/availability
// ============================================================
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateBlockedSlotDto } from './dto/create-blocked-slot.dto';
import { UpdateWorkScheduleDto } from './dto/update-work-schedule.dto';
import { WorkScheduleService } from './work-schedule.service';

// Mọi route đều phải đăng nhập; quyền cụ thể khai báo bằng @Roles
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('work-schedule')
export class WorkScheduleController {
  constructor(private readonly workScheduleService: WorkScheduleService) {}

  // GET /api/work-schedule - chỉ PT xem cấu hình đầy đủ (gồm lý do/ID khung chặn nội bộ).
  // Học viên chỉ xem khả dụng qua GET /sessions/availability với lý do an toàn.
  @Roles('PT')
  @Get()
  findAll() {
    return this.workScheduleService.findAll();
  }

  // PUT /api/work-schedule - chỉ PT cập nhật giờ làm 7 ngày
  @Roles('PT')
  @Put()
  update(@Body() dto: UpdateWorkScheduleDto) {
    return this.workScheduleService.update(dto);
  }

  // POST /api/work-schedule/blocked-slots - chỉ PT chặn ngày / khung giờ
  @Roles('PT')
  @Post('blocked-slots')
  createBlockedSlot(@Body() dto: CreateBlockedSlotDto) {
    return this.workScheduleService.createBlockedSlot(dto);
  }

  // DELETE /api/work-schedule/blocked-slots/:id - chỉ PT mở lại ngày / giờ
  @Roles('PT')
  @Delete('blocked-slots/:id')
  removeBlockedSlot(@Param('id', ParseIntPipe) id: number) {
    return this.workScheduleService.removeBlockedSlot(id);
  }
}
