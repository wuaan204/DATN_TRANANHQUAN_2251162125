// ============================================================
// ClientsController - tổng Controller, chỉ nhận request và gọi Service
// Route gốc: /api/clients
// ============================================================
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ClientsService } from './clients.service';
import { ConfirmClientContactDto } from './dto/confirm-client-contact.dto';
import { CreateClientDto } from './dto/create-client.dto';
import { RenewClientPackageDto } from './dto/renew-client-package.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { ZaloWebhookDto } from './dto/zalo-webhook.dto';

// Pipe riêng cho các route ghi hồ sơ: chặn field lạ (mass assignment)
const clientWritePipe = new ValidationPipe({
  whitelist: true,
  transform: true,
  forbidNonWhitelisted: true,
});

const CREATE_FIELDS = new Set(['name', 'phone', 'goal', 'packageTotal', 'note']);
const UPDATE_FIELDS = new Set(['name', 'phone', 'goal', 'status', 'note']);
const RENEW_FIELDS = new Set(['additionalSessions']);
const CONTACT_CONFIRM_FIELDS = new Set(['zaloRevision']);

// ValidationPipe toàn cục có thể đã loại field lạ khỏi DTO trước khi tới controller,
// nên kiểm tra thêm raw body để chặn mass assignment rõ ràng bằng 400.
function assertOnlyFields(body: unknown, allowed: Set<string>) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return;
  const extra = Object.keys(body as Record<string, unknown>).filter(
    (key) => !allowed.has(key),
  );
  if (extra.length > 0) {
    throw new BadRequestException(
      `Không được phép gửi trường: ${extra.join(', ')}`,
    );
  }
}

// Toàn bộ module quản lý học viên là vùng quản trị của PT
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PT')
@Controller('clients')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  // GET /api/clients?archived=true - danh sách học viên chưa/đã lưu trữ
  @Get()
  findAll(@Query('archived') archived?: string) {
    return this.clientsService.findAll({ archived: archived === 'true' });
  }

  // GET /api/clients/:id - chi tiết học viên + lịch sử
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.clientsService.findOne(id);
  }

  // POST /api/clients - thêm học viên mới + tài khoản CLIENT
  @Post()
  @UsePipes(clientWritePipe)
  create(@Req() req: Request, @Body() dto: CreateClientDto) {
    assertOnlyFields(req.body, CREATE_FIELDS);
    return this.clientsService.create(dto);
  }

  // PATCH /api/clients/:id/renew - gia hạn gói tập (cộng thêm số buổi)
  @Patch(':id/renew')
  @UsePipes(clientWritePipe)
  renew(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
    @Body() dto: RenewClientPackageDto,
  ) {
    assertOnlyFields(req.body, RENEW_FIELDS);
    return this.clientsService.renew(id, dto);
  }

  // PATCH /api/clients/:id - sửa thông tin hồ sơ cơ bản
  @Patch(':id')
  @UsePipes(clientWritePipe)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
    @Body() dto: UpdateClientDto,
  ) {
    assertOnlyFields(req.body, UPDATE_FIELDS);
    return this.clientsService.update(id, dto);
  }

  // DELETE /api/clients/:id - lưu trữ mềm (giữ lịch sử)
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.clientsService.remove(id);
  }

  // POST /api/clients/:id/zalo-webhook - giả lập khách nhắn Zalo
  @Post(':id/zalo-webhook')
  handleZaloWebhook(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ZaloWebhookDto,
  ) {
    return this.clientsService.handleZaloWebhook(id, dto);
  }

  // POST /api/clients/:id/zalo-contact - PT xác nhận đã liên hệ theo zaloRevision
  @Post(':id/zalo-contact')
  @UsePipes(clientWritePipe)
  markZaloContacted(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
    @Body() dto: ConfirmClientContactDto,
  ) {
    assertOnlyFields(req.body, CONTACT_CONFIRM_FIELDS);
    return this.clientsService.markZaloContacted(id, dto);
  }
}
