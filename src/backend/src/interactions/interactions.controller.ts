// ============================================================
// InteractionsController - Route gốc: /api/interactions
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
import { CreateInteractionDto } from './dto/create-interaction.dto';
import { InteractionsService } from './interactions.service';

// Ghi chú tương tác là dữ liệu nội bộ của PT -> chỉ PT được truy cập
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PT')
@Controller('interactions')
export class InteractionsController {
  constructor(private readonly interactionsService: InteractionsService) {}

  // GET /api/interactions?clientId=1 - lịch sử ghi chú của khách
  @Get()
  findAll(
    @Query('clientId', new ParseIntPipe({ optional: true }))
    clientId?: number,
  ) {
    return this.interactionsService.findAll(clientId);
  }

  // POST /api/interactions - thêm ghi chú + cập nhật lastInteractionAt
  @Post()
  create(@Body() dto: CreateInteractionDto) {
    return this.interactionsService.create(dto);
  }

  // PATCH /api/interactions/:id/toggle - đảo trạng thái isActionDone
  @Patch(':id/toggle')
  toggleAction(@Param('id', ParseIntPipe) id: number) {
    return this.interactionsService.toggleAction(id);
  }

  // DELETE /api/interactions/:id - xóa ghi chú
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.interactionsService.remove(id);
  }
}
