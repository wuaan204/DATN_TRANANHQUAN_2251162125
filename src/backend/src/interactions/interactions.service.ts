// ============================================================
// InteractionsService - nghiệp vụ lịch sử ghi chú / tương tác
// ============================================================
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInteractionDto } from './dto/create-interaction.dto';

@Injectable()
export class InteractionsService {
  constructor(private readonly prisma: PrismaService) {}

  // ----- Helper: tìm ghi chú, ném 404 nếu không có -----
  private async findLogOrFail(id: number) {
    const log = await this.prisma.interactionLog.findUnique({ where: { id } });
    if (!log) {
      throw new NotFoundException('Không tìm thấy ghi chú tương tác');
    }
    return log;
  }

  // Danh sách ghi chú (lọc theo clientId), mới nhất trước
  async findAll(clientId?: number) {
    return this.prisma.interactionLog.findMany({
      where: clientId ? { clientId } : {},
      orderBy: { createdAt: 'desc' },
    });
  }

  // Tạo ghi chú mới + cập nhật mốc tương tác của khách trong cùng transaction
  async create(dto: CreateInteractionDto) {
    return this.prisma.$transaction(async (tx) => {
      const client = await tx.client.findFirst({
        where: { id: dto.clientId, isArchived: false },
      });
      if (!client) {
        throw new NotFoundException('Không tìm thấy học viên');
      }

      const log = await tx.interactionLog.create({
        data: {
          clientId: dto.clientId,
          content: dto.content,
          nextAction: dto.nextAction ?? '',
          isActionDone: dto.isActionDone ?? false,
        },
      });

      // Ghi chú mới = vừa tương tác -> giảm inactiveDays
      await tx.client.update({
        where: { id: dto.clientId },
        data: { lastInteractionAt: new Date() },
      });

      return log;
    });
  }

  // Đánh dấu hoàn thành / chưa hoàn thành việc tiếp theo
  async toggleAction(id: number) {
    const log = await this.findLogOrFail(id);

    return this.prisma.interactionLog.update({
      where: { id },
      data: { isActionDone: !log.isActionDone },
    });
  }

  // Xóa ghi chú nhập nhầm
  async remove(id: number) {
    await this.findLogOrFail(id);
    await this.prisma.interactionLog.delete({ where: { id } });
    return { message: 'Đã xóa ghi chú tương tác' };
  }
}
