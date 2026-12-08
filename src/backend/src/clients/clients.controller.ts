// ============================================================
// ClientsController - tầng Controller, chỉ nhận request và gọi Service
// Route gốc: /api/clients
// ============================================================
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ClientsService } from './clients.service';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { ZaloWebhookDto } from './dto/zalo-webhook.dto';

// Toàn bộ module quản lý học viên là vùng quản trị của PT
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PT')
@Controller('clients')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  // GET /api/clients - danh sách học viên đang hoạt động
  @Get()
  findAll() {
    return this.clientsService.findAll();
  }

  // POST /api/clients/demo/bulk-seed - tạo 500 học viên mẫu
  // Khai báo trước route ':id' để tránh bị hiểu nhầm là id
  @Post('demo/bulk-seed')
  seedBulkClients() {
    return this.clientsService.seedBulkClients();
  }

  // POST /api/clients/demo/reset - xóa dữ liệu mẫu, khôi phục 5 học viên gốc
  @Post('demo/reset')
  resetDemoData() {
    return this.clientsService.resetDemoData();
  }

  // GET /api/clients/:id - chi tiết học viên + lịch sử
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.clientsService.findOne(id);
  }

  // POST /api/clients - thêm học viên mới
  @Post()
  create(@Body() dto: CreateClientDto) {
    return this.clientsService.create(dto);
  }

  // PATCH /api/clients/:id - sửa thông tin cơ bản
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateClientDto,
  ) {
    return this.clientsService.update(id, dto);
  }

  // DELETE /api/clients/:id - xóa mềm (giữ lịch sử)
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

  // POST /api/clients/:id/zalo-contact - đánh dấu đã liên hệ qua Zalo
  @Post(':id/zalo-contact')
  markZaloContacted(@Param('id', ParseIntPipe) id: number) {
    return this.clientsService.markZaloContacted(id);
  }
}
