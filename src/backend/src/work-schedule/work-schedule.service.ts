// ============================================================
// WorkScheduleService - giờ làm việc T2..CN + ngày/giờ bị chặn
// Controller -> Service -> PrismaService (đúng 2 tầng)
// ============================================================
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { resolveDateLabel } from '../sessions/date-utils';
import { CreateBlockedSlotDto } from './dto/create-blocked-slot.dto';
import { UpdateWorkScheduleDto } from './dto/update-work-schedule.dto';
import { DEFAULT_WORK_SCHEDULES } from './work-schedule.constants';

@Injectable()
export class WorkScheduleService {
  constructor(private readonly prisma: PrismaService) {}

  // ----- Helper: sắp xếp T2 -> T7 -> CN thay vì 0 -> 6 -----
  private sortSchedules<T extends { dayOfWeek: number }>(schedules: T[]): T[] {
    return [...schedules].sort((a, b) => {
      const aOrder = a.dayOfWeek === 0 ? 7 : a.dayOfWeek;
      const bOrder = b.dayOfWeek === 0 ? 7 : b.dayOfWeek;
      return aOrder - bOrder;
    });
  }

  // ----- Helper: tự tạo 7 dòng mặc định nếu bảng còn thiếu -----
  private async ensureDefaults(): Promise<void> {
    const count = await this.prisma.workSchedule.count();

    // Bảng đã đủ 7 thứ -> không ghi gì thêm
    if (count >= 7) {
      return;
    }

    // skipDuplicates giúp chạy lại nhiều lần vẫn không tạo trùng dayOfWeek
    await this.prisma.workSchedule.createMany({
      data: DEFAULT_WORK_SCHEDULES,
      skipDuplicates: true,
    });
  }

  // GET /api/work-schedule - 7 ngày làm việc + danh sách ngày/giờ bị chặn
  async findAll() {
    await this.ensureDefaults();

    const [schedules, blockedSlots] = await Promise.all([
      this.prisma.workSchedule.findMany(),
      this.prisma.blockedSlot.findMany({ orderBy: { createdAt: 'desc' } }),
    ]);

    return {
      schedules: this.sortSchedules(schedules),
      blockedSlots,
    };
  }

  // PUT /api/work-schedule - cập nhật cả 7 ngày trong 1 transaction
  async update(dto: UpdateWorkScheduleDto) {
    // Kiểm tra đủ và không trùng 7 thứ (0..6)
    const dayOfWeeks = dto.schedules.map((item) => item.dayOfWeek);
    const hasAllDays =
      new Set(dayOfWeeks).size === 7 &&
      [0, 1, 2, 3, 4, 5, 6].every((day) => dayOfWeeks.includes(day));

    if (!hasAllDays) {
      throw new BadRequestException(
        'Mỗi thứ từ T2 đến CN phải xuất hiện đúng 1 lần',
      );
    }

    // $transaction đảm bảo hoặc cập nhật cả 7 dòng, hoặc không dòng nào
    const dayLabels = new Map(
      DEFAULT_WORK_SCHEDULES.map((day) => [day.dayOfWeek, day.dayLabel]),
    );

    await this.prisma.$transaction(
      dto.schedules.map((item) =>
        this.prisma.workSchedule.upsert({
          where: { dayOfWeek: item.dayOfWeek },
          update: {
            dayLabel: dayLabels.get(item.dayOfWeek)!,
            isWorking: item.isWorking,
            activeSlots: item.activeSlots,
          },
          create: {
            dayOfWeek: item.dayOfWeek,
            dayLabel: dayLabels.get(item.dayOfWeek)!,
            isWorking: item.isWorking,
            activeSlots: item.activeSlots,
          },
        }),
      ),
    );

    const schedules = await this.prisma.workSchedule.findMany();
    return this.sortSchedules(schedules);
  }

  // POST /api/work-schedule/blocked-slots - chặn ngày / khung giờ
  async createBlockedSlot(dto: CreateBlockedSlotDto) {
    // Đổi "Hôm nay" / "Ngày mai" / "DD/MM/YYYY" sang ngày chuẩn DD/MM/YYYY
    const { normalizedDate } = resolveDateLabel(dto.dateLabel);

    // Không cho chặn trùng cùng ngày + cùng khung giờ
    const existing = await this.prisma.blockedSlot.findFirst({
      where: { normalizedDate, time: dto.time },
    });
    if (existing) {
      throw new ConflictException(
        'Ngày hoặc khung giờ này đã được chặn trước đó',
      );
    }

    try {
      return await this.prisma.blockedSlot.create({
        data: {
          normalizedDate,
          time: dto.time,
          reason: dto.reason?.trim() || 'PT bận / Nghỉ',
        },
      });
    } catch (error) {
      // Hai request đồng thời có thể lọt qua findFirst -> unique index chặn lại
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Ngày hoặc khung giờ này đã được chặn trước đó',
        );
      }
      throw error;
    }
  }

  // DELETE /api/work-schedule/blocked-slots/:id - mở lại ngày / khung giờ
  async removeBlockedSlot(id: number) {
    const blockedSlot = await this.prisma.blockedSlot.findUnique({
      where: { id },
    });
    if (!blockedSlot) {
      throw new NotFoundException('Không tìm thấy lịch chặn');
    }

    await this.prisma.blockedSlot.delete({ where: { id } });
    return { success: true, id };
  }
}
