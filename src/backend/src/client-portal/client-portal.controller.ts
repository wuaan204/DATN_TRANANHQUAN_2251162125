// ============================================================
// ClientPortalController - Route gốc: /api/client-portal
// Chỉ role CLIENT được gọi; mọi dữ liệu lọc theo req.user.clientId
// ============================================================
import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { RequestWithUser } from '../auth/auth.types';
import { ClientPortalService } from './client-portal.service';
import { SendZaloMessageDto } from './dto/send-zalo-message.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CLIENT')
@Controller('client-portal')
export class ClientPortalController {
  constructor(private readonly clientPortalService: ClientPortalService) {}

  // GET /api/client-portal/profile - hồ sơ + tiến độ gói của chính mình
  @Get('profile')
  getProfile(@Req() req: RequestWithUser) {
    return this.clientPortalService.getProfile(req.user);
  }

  // GET /api/client-portal/sessions - buổi tập + yêu cầu đổi lịch của chính mình
  @Get('sessions')
  getSessions(@Req() req: RequestWithUser) {
    return this.clientPortalService.getSessions(req.user);
  }

  // GET /api/client-portal/inbody - chỉ số InBody của chính mình
  @Get('inbody')
  getInbody(@Req() req: RequestWithUser) {
    return this.clientPortalService.getInbody(req.user);
  }

  // POST /api/client-portal/zalo-message - giả lập Webhook Zalo OA:
  // học viên gửi tin nhắn, backend đẩy thẳng vào CRM của PT
  @Post('zalo-message')
  sendZaloMessage(
    @Req() req: RequestWithUser,
    @Body() dto: SendZaloMessageDto,
  ) {
    return this.clientPortalService.sendZaloMessage(req.user, dto);
  }
}
