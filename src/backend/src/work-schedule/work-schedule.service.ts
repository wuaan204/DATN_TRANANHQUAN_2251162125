// ============================================================
// WorkScheduleService - giờ làm việc T2..CN + ngày/giờ bị chặn
// Phase 2: UC-03, transaction + calendar lock + kiểm tra xung đột.
// ============================================================
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { acquireCalendarLock, throwMappedConstraintError } from '../common/transaction-locks';
import {
  fromPrismaDate,
  getSlotDateRange,
  resolveBusinessDate,
  toPrismaDate,
  ymdToDisplayDate,
} from '../sessions/date-utils';
import {
  SESSION_STATUS,
  STANDARD_TIME_SLOTS,
} from '../sessions/sessions.constants';
import { CreateBlockedSlotDto } from './dto/create-blocked-slot.dto';
import { UpdateWorkScheduleDto } from './dto/update-work-schedule.dto';
import {
  BLOCKED_SLOT_OPTIONS,
  DEFAULT_WORK_SCHEDULES,
} from './work-schedule.constants';

type AffectedSession = {
  id: number;
  clientId: number;
  clientName: string;
  date: string;
  time: string;
};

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

  private findAffectedSessions(
    sessions: Array<{
      id: number;
      clientId: number;
      sessionDateCanonical: Date;
      time: string;
      client: { name: string };
    }>,
    predicate: (session: {
      id: number;
      clientId: number;
      sessionDateCanonical: Date;
      time: string;
      client: { name: string };
    }, ymd: string, start: Date) => boolean,
    now: Date,
  ): AffectedSession[] {
    const affected: AffectedSession[] = [];
    for (const session of sessions) {
      const ymd = fromPrismaDate(session.sessionDateCanonical);
      if (!ymd) continue;
      const range = getSlotDateRange(ymd, session.time);
      // Chỉ các buổi chưa diễn ra (chưa bắt đầu) mới cần bảo vệ khỏi thay đổi lịch.
      if (range.start.getTime() <= now.getTime()) continue;
      if (predicate(session, ymd, range.start)) {
        affected.push({
          id: session.id,
          clientId: session.clientId,
          clientName: session.client.name,
          date: ymdToDisplayDate(ymd),
          time: session.time,
        });
      }
    }
    return affected;
  }

  private formatAffectedMessage(prefix: string, affected: AffectedSession[]): string {
    const detail = affected
      .slice(0, 5)
      .map((item) => `#${item.id} ${item.date} ${item.time} (${item.clientName})`)
      .join('; ');
    return `${prefix}: ${affected.length} buổi tập đang giữ chỗ bị ảnh hưởng (${detail}${affected.length > 5 ? '; ...' : ''}). Vui lòng xử lý các buổi này trước.`;
  }

  // PUT /api/work-schedule - cập nhật cả 7 ngày trong 1 transaction + kiểm tra xung đột
  async update(dto: UpdateWorkScheduleDto, now: Date = new Date()) {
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

    for (const item of dto.schedules) {
      if (!Array.isArray(item.activeSlots)) {
        throw new BadRequestException('Khung giờ làm việc không hợp lệ');
      }
      if (new Set(item.activeSlots).size !== item.activeSlots.length) {
        throw new BadRequestException(
          'Khung giờ làm việc không được trùng nhau trong cùng ngày',
        );
      }
      if (
        item.activeSlots.some(
          (slot) => !STANDARD_TIME_SLOTS.includes(slot),
        )
      ) {
        throw new BadRequestException('Khung giờ không hợp lệ');
      }
    }

    const dayLabels = new Map(
      DEFAULT_WORK_SCHEDULES.map((day) => [day.dayOfWeek, day.dayLabel]),
    );

    return this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      // Kiểm tra các buổi Sắp tới chưa bắt đầu có bị mất khả dụng bởi cấu hình mới không.
      // Tra client riêng thay vì include bắt buộc để an toàn khi cleanup dữ liệu đồng thời.
      const upcomingSessions = await tx.session.findMany({
        where: { status: SESSION_STATUS.SCHEDULED },
      });
      const affectedClientIds = [
        ...new Set(upcomingSessions.map((item) => item.clientId)),
      ];
      const affectedClients =
        affectedClientIds.length > 0
          ? await tx.client.findMany({
              where: { id: { in: affectedClientIds } },
              select: { id: true, name: true },
            })
          : [];
      const affectedClientById = new Map(
        affectedClients.map((item) => [item.id, item]),
      );
      const upcomingWithClient = upcomingSessions
        .map((session) => {
          const owner = affectedClientById.get(session.clientId);
          return owner ? { ...session, client: owner } : null;
        })
        .filter(
          (
            item,
          ): item is (typeof upcomingSessions)[number] & {
            client: { id: number; name: string };
          } => item !== null,
        );
      const newByDay = new Map(
        dto.schedules.map((item) => [item.dayOfWeek, item]),
      );
      const affected = this.findAffectedSessions(
        upcomingWithClient,
        (session, ymd) => {
          const dayOfWeek = resolveBusinessDate(ymd, now).dayOfWeek;
          const config = newByDay.get(dayOfWeek);
          return Boolean(
            !config ||
              !config.isWorking ||
              !config.activeSlots.includes(session.time),
          );
        },
        now,
      );

      if (affected.length > 0) {
        throw new ConflictException({
          message: this.formatAffectedMessage(
            'Không thể cập nhật lịch làm việc',
            affected,
          ),
          affectedSessions: affected,
        });
      }

      for (const item of dto.schedules) {
        await tx.workSchedule.upsert({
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
        });
      }

      const schedules = await tx.workSchedule.findMany();
      return this.sortSchedules(schedules);
    });
  }

  // POST /api/work-schedule/blocked-slots - chặn ngày / khung giờ
  async createBlockedSlot(dto: CreateBlockedSlotDto, now: Date = new Date()) {
    if (!BLOCKED_SLOT_OPTIONS.includes(dto.time)) {
      throw new BadRequestException(
        'Thời gian phải là "ALL" hoặc một khung giờ chuẩn',
      );
    }

    const businessDate = resolveBusinessDate(dto.dateLabel, now);
    const blockedDate = toPrismaDate(businessDate.ymd);

    return this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const existing = await tx.blockedSlot.findMany({
        where: { blockedDate },
      });

      if (existing.some((slot) => slot.time === dto.time)) {
        throw new ConflictException(
          'Ngày hoặc khung giờ này đã được chặn trước đó',
        );
      }
      if (
        dto.time !== 'ALL' &&
        existing.some((slot) => slot.time === 'ALL')
      ) {
        throw new ConflictException(
          'Ngày này đã bị chặn cả ngày; hãy mở lại trước khi chặn từng khung giờ',
        );
      }
      if (
        dto.time === 'ALL' &&
        existing.some((slot) => slot.time !== 'ALL')
      ) {
        throw new ConflictException(
          'Ngày này đang có khung giờ bị chặn riêng; hãy mở lại trước khi chặn cả ngày',
        );
      }

      // Không chặn khung giờ đang có buổi Sắp tới chưa diễn ra.
      const scheduledSessions = await tx.session.findMany({
        where: {
          sessionDateCanonical: blockedDate,
          status: SESSION_STATUS.SCHEDULED,
        },
      });
      const scheduledClientIds = [
        ...new Set(scheduledSessions.map((item) => item.clientId)),
      ];
      const scheduledClients =
        scheduledClientIds.length > 0
          ? await tx.client.findMany({
              where: { id: { in: scheduledClientIds } },
              select: { id: true, name: true },
            })
          : [];
      const scheduledClientById = new Map(
        scheduledClients.map((item) => [item.id, item]),
      );
      const scheduledWithClient = scheduledSessions
        .map((session) => {
          const owner = scheduledClientById.get(session.clientId);
          return owner ? { ...session, client: owner } : null;
        })
        .filter(
          (
            item,
          ): item is (typeof scheduledSessions)[number] & {
            client: { id: number; name: string };
          } => item !== null,
        );
      const affected = this.findAffectedSessions(
        scheduledWithClient,
        (session) => dto.time === 'ALL' || session.time === dto.time,
        now,
      );
      if (affected.length > 0) {
        throw new ConflictException({
          message: this.formatAffectedMessage(
            dto.time === 'ALL'
              ? 'Không thể chặn cả ngày vì đang có buổi tập giữ chỗ'
              : 'Không thể chặn khung giờ vì đang có buổi tập giữ chỗ',
            affected,
          ),
          affectedSessions: affected,
        });
      }

      try {
        return await tx.blockedSlot.create({
          data: {
            // normalizedDate là trường legacy, luôn sinh từ ngày chuẩn blockedDate.
            normalizedDate: businessDate.normalizedDate,
            blockedDate,
            time: dto.time,
            reason: dto.reason?.trim() || 'PT bận / Nghỉ',
          },
        });
      } catch (error) {
        throwMappedConstraintError(error, {
          unique: 'Ngày hoặc khung giờ này đã được chặn trước đó',
          check: 'Dữ liệu lịch chặn không hợp lệ',
        });
      }
    });
  }

  // DELETE /api/work-schedule/blocked-slots/:id - mở lại ngày / khung giờ
  async removeBlockedSlot(id: number) {
    return this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const blockedSlot = await tx.blockedSlot.findUnique({
        where: { id },
      });
      if (!blockedSlot) {
        throw new NotFoundException('Không tìm thấy lịch chặn');
      }

      await tx.blockedSlot.delete({ where: { id } });
      return { success: true, id };
    });
  }
}
