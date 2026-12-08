// ============================================================
// InbodyController - Route gốc: /api/inbody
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
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateInBodyDto } from './dto/create-inbody.dto';
import { UpdateInBodyDto } from './dto/update-inbody.dto';
import { InbodyService } from './inbody.service';

// Nhập / sửa / xóa chỉ số InBody là quyền của PT
// (học viên xem dữ liệu của mình qua GET /api/client-portal/inbody)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PT')
@Controller('inbody')
export class InbodyController {
  constructor(private readonly inbodyService: InbodyService) {}

  // GET /api/inbody?clientId=1 - danh sách chỉ số, mới nhất trước
  @Get()
  findAll(
    @Query('clientId', new ParseIntPipe({ optional: true }))
    clientId?: number,
  ) {
    return this.inbodyService.findAll(clientId);
  }

  // POST /api/inbody - thêm bản ghi đo
  @Post()
  create(@Body() dto: CreateInBodyDto) {
    return this.inbodyService.create(dto);
  }

  // PATCH /api/inbody/:id - sửa số liệu nhập sai
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateInBodyDto,
  ) {
    return this.inbodyService.update(id, dto);
  }

  // DELETE /api/inbody/:id - xóa bản ghi nhập nhầm
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.inbodyService.remove(id);
  }
}
