// ============================================================
// SessionsController - Route gốc: /api/sessions
// ============================================================
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { RequestWithUser } from '../auth/auth.types';
import { CancelSessionDto } from './dto/cancel-session.dto';
import { CreateSessionDto } from './dto/create-session.dto';
import { RescheduleSessionDto } from './dto/reschedule-session.dto';
import { SessionsService } from './sessions.service';

// Mặc định mọi thao tác lịch tập là của PT...
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PT')
@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  // GET /api/sessions?date=&clientId=&status= - lịch tập kèm tên/SĐT học viên
  @Get()
  findAll(
    @Query('date') date?: string,
    @Query('clientId') clientId?: string,
    @Query('status') status?: string,
  ) {
    return this.sessionsService.findAll({
      date,
      clientId: clientId !== undefined ? Number(clientId) : undefined,
      status,
    });
  }

  // GET /api/sessions/availability?dateLabel=Hôm nay - 7 khung giờ trống/kín
  // ...riêng xem lịch trống thì cả PT và CLIENT đều dùng được
  @Roles('PT', 'CLIENT')
  @Get('availability')
  getAvailability(
    @Req() req: RequestWithUser,
    @Query('dateLabel') dateLabel?: string,
  ) {
    return this.sessionsService.getSlotAvailability(
      dateLabel || 'Hôm nay',
      req.user.role,
    );
  }

  // POST /api/sessions - đặt buổi tập mới
  @Post()
  create(@Body() dto: CreateSessionDto) {
    return this.sessionsService.create(dto);
  }

  // PATCH /api/sessions/:id/complete - điểm danh hoàn thành (transaction)
  @Patch(':id/complete')
  complete(@Param('id', ParseIntPipe) id: number) {
    return this.sessionsService.complete(id);
  }

  // PATCH /api/sessions/:id/cancel - hủy / vắng mặt
  @Patch(':id/cancel')
  cancel(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelSessionDto,
  ) {
    return this.sessionsService.cancel(id, dto);
  }

  // PATCH /api/sessions/:id/remind - xác nhận đã nhắc lịch
  @Patch(':id/remind')
  remind(@Param('id', ParseIntPipe) id: number) {
    return this.sessionsService.remind(id);
  }

  // PATCH /api/sessions/:id/reschedule - đổi ngày/giờ và trả tin nhắn Zalo
  @Patch(':id/reschedule')
  reschedule(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RescheduleSessionDto,
  ) {
    return this.sessionsService.reschedule(id, dto);
  }
}
