// ============================================================
// InteractionsService - nghiệp vụ lịch sử ghi chú / tương tác
// Phase 5: D13 - ghi chú nội bộ là INTERNAL_NOTE/NOTE_CREATED,
// không thay đổi lastInteractionAt/lastWorkoutDate/gói/Zalo.
// ============================================================
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { lockClientRow } from '../common/transaction-locks';
import { CreateInteractionDto } from './dto/create-interaction.dto';

@Injectable()
export class InteractionsService {
  constructor(private readonly prisma: PrismaService) {}

  // Chỉ ghi chú nội bộ do PT tạo mới được phép đổi trạng thái / xóa.
  // Log liên hệ, sự kiện buổi, hệ thống và log legacy (kind/eventType null)
  // là lịch sử chỉ đọc; không tự suy diễn/ phân loại lại.
  private isMutableInternalNote(log: {
    kind: string | null;
    eventType: string | null;
  }): boolean {
    return log.kind === 'INTERNAL_NOTE' && log.eventType === 'NOTE_CREATED';
  }

  // Danh sách ghi chú (lọc theo clientId), mới nhất trước.
  // Không suy diễn/tự phân loại lại log legacy kind/eventType = null.
  async findAll(clientId?: number) {
    if (
      clientId !== undefined &&
      (!Number.isInteger(clientId) || clientId < 1)
    ) {
      throw new BadRequestException('clientId không hợp lệ');
    }
    return this.prisma.interactionLog.findMany({
      where: clientId !== undefined ? { clientId } : {},
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  // Tạo ghi chú nội bộ: chỉ ghi INTERNAL_NOTE/NOTE_CREATED, không cập nhật
  // lastInteractionAt/lastWorkoutDate/gói tập/Zalo (D13).
  async create(dto: CreateInteractionDto, now: Date = new Date()) {
    const content = (dto?.content ?? '').trim();
    if (!content) {
      throw new BadRequestException('Nội dung ghi chú không được để trống');
    }
    const nextAction = (dto.nextAction ?? '').trim();

    return this.prisma.$transaction(async (tx) => {
      const locked = await lockClientRow(tx, dto.clientId);
      if (!locked) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      const client = await tx.client.findUnique({
        where: { id: dto.clientId },
      });
      if (!client) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      if (client.isArchived) {
        throw new BadRequestException(
          'Không thể thêm ghi chú cho học viên đã lưu trữ',
        );
      }

      return tx.interactionLog.create({
        data: {
          clientId: dto.clientId,
          content,
          nextAction,
          isActionDone: dto.isActionDone ?? false,
          kind: 'INTERNAL_NOTE',
          eventType: 'NOTE_CREATED',
          createdAt: now,
        },
      });
    });
  }

  // Khóa Client theo đúng lock order, kiểm tra lại log trong transaction
  // và chỉ cho phép mutation với INTERNAL_NOTE/NOTE_CREATED của hồ sơ chưa lưu trữ.
  private async assertMutableLogInTransaction(
    tx: Prisma.TransactionClient,
    id: number,
  ) {
    const initial = await tx.interactionLog.findUnique({ where: { id } });
    if (!initial) {
      throw new NotFoundException('Không tìm thấy ghi chú tương tác');
    }
    const locked = await lockClientRow(tx, initial.clientId);
    if (!locked) {
      throw new NotFoundException('Không tìm thấy học viên');
    }
    const client = await tx.client.findUnique({
      where: { id: initial.clientId },
    });
    if (!client) {
      throw new NotFoundException('Không tìm thấy học viên');
    }
    if (client.isArchived) {
      throw new BadRequestException(
        'Không thể thay đổi lịch sử tương tác của học viên đã lưu trữ',
      );
    }
    const log = await tx.interactionLog.findUnique({ where: { id } });
    if (!log) {
      throw new NotFoundException('Không tìm thấy ghi chú tương tác');
    }
    if (!this.isMutableInternalNote(log)) {
      throw new BadRequestException(
        'Chỉ có thể thay đổi ghi chú nội bộ do PT tạo; lịch sử liên hệ/sự kiện là chỉ đọc',
      );
    }
    return log;
  }

  // Đánh dấu hoàn thành / chưa hoàn thành việc tiếp theo
  async toggleAction(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const log = await this.assertMutableLogInTransaction(tx, id);
      return tx.interactionLog.update({
        where: { id },
        data: { isActionDone: !log.isActionDone },
      });
    });
  }

  // Xóa ghi chú nhập nhầm
  async remove(id: number) {
    return this.prisma.$transaction(async (tx) => {
      await this.assertMutableLogInTransaction(tx, id);
      await tx.interactionLog.delete({ where: { id } });
      return { message: 'Đã xóa ghi chú tương tác' };
    });
  }
}
