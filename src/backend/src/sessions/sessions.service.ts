// ============================================================
// SessionsService - nghiệp vụ lịch tập, điểm danh, đổi lịch
// Phase 2: UC-11, UC-04, nền tảng locking/transaction.
// ============================================================
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UserRole } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { invalidatePendingRescheduleRequests } from '../common/session-invalidation';
import { CancelSessionDto } from './dto/cancel-session.dto';
import { CreateSessionDto } from './dto/create-session.dto';
import { RescheduleSessionDto } from './dto/reschedule-session.dto';
import {
  assertSlotBookable,
  buildSlotAvailability,
} from './slot-availability';
import {
  REMINDER_STATUS,
  SCHEDULED_COMPAT_STATUSES,
  SESSION_STATUS,
  STANDARD_TIME_SLOTS,
} from './sessions.constants';
import {
  fromPrismaDate,
  getSlotDateRange,
  getVietnamDateFromInstant,
  resolveBusinessDate,
  toPrismaDate,
  ymdToDisplayDate,
} from './date-utils';
import {
  acquireCalendarLock,
  lockClientRow,
  throwMappedConstraintError,
} from '../common/transaction-locks';

type SessionListFilters = {
  date?: string;
  clientId?: number;
  status?: string;
};

@Injectable()
export class SessionsService {
  constructor(private readonly prisma: PrismaService) {}

  private assertStandardSlot(time: string): void {
    if (!STANDARD_TIME_SLOTS.includes(time)) {
      throw new BadRequestException('Khung giờ không hợp lệ');
    }
  }

  private getSessionYmd(session: { sessionDateCanonical: Date | null }): string {
    const ymd = fromPrismaDate(session.sessionDateCanonical);
    if (!ymd) {
      throw new BadRequestException(
        'Buổi tập chưa có ngày chuẩn hợp lệ',
      );
    }
    return ymd;
  }

  // ----- Helper: tìm buổi tập, ném 404 nếu không có -----
  private async findSessionOrFail(id: number) {
    const session = await this.prisma.session.findUnique({ where: { id } });
    if (!session) {
      throw new NotFoundException('Không tìm thấy buổi tập');
    }
    return session;
  }

  // Danh sách toàn bộ buổi tập kèm thông tin học viên (làm phẳng để frontend dễ dùng)
  async findAll(filters: SessionListFilters = {}) {
    const where: Record<string, unknown> = {};

    if (filters.clientId !== undefined) {
      if (
        !Number.isInteger(filters.clientId) ||
        filters.clientId < 1
      ) {
        throw new BadRequestException('clientId không hợp lệ');
      }
      where.clientId = filters.clientId;
    }

    if (filters.status) {
      const allowedStatuses: string[] = Object.values(SESSION_STATUS);
      if (!allowedStatuses.includes(filters.status)) {
        throw new BadRequestException('Trạng thái buổi tập không hợp lệ');
      }
      where.status = filters.status;
    }

    if (filters.date) {
      const businessDate = resolveBusinessDate(filters.date);
      where.sessionDateCanonical = toPrismaDate(businessDate.ymd);
    }

    const sessions = await this.prisma.session.findMany({
      where,
      orderBy: [{ sessionDateCanonical: 'desc' }, { time: 'desc' }],
    });
    if (sessions.length === 0) return [];
    const clients = await this.prisma.client.findMany({
      where: { id: { in: [...new Set(sessions.map((item) => item.clientId))] } },
      select: {
        id: true,
        name: true,
        phone: true,
        packageUsed: true,
        packageTotal: true,
      },
    });
    const clientById = new Map(clients.map((item) => [item.id, item]));
    return sessions
      .map((session) => {
        const client = clientById.get(session.clientId);
        if (!client) return null;
        return {
          ...session,
          clientName: client.name,
          phone: client.phone,
          packageUsed: client.packageUsed,
          packageTotal: client.packageTotal,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }

  // Kiểm tra 7 khung giờ theo đúng ngày + giờ làm việc + ngày nghỉ + lịch đã đặt.
  // CLIENT chỉ được biết khung giờ đó "đã có lịch", không thấy tên/ID học viên khác.
  async getSlotAvailability(
    dateLabel = 'Hôm nay',
    role: UserRole = 'PT',
    now: Date = new Date(),
  ) {
    return buildSlotAvailability(this.prisma, dateLabel, role, undefined, now);
  }

  // Tạo buổi tập mới: kiểm tra học viên, gói, thời gian, availability trong cùng transaction.
  async create(dto: CreateSessionDto, now: Date = new Date()) {
    this.assertStandardSlot(dto.time);

    const businessDate = resolveBusinessDate(dto.dateLabel, now);
    const canonicalDate = toPrismaDate(businessDate.ymd);
    const timeRange = getSlotDateRange(businessDate.ymd, dto.time);
    if (timeRange.start.getTime() <= now.getTime()) {
      throw new BadRequestException(
        'Thời điểm bắt đầu buổi tập phải ở tương lai',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);
      const lockedClient = await lockClientRow(tx, dto.clientId);
      if (!lockedClient) {
        throw new NotFoundException('Không tìm thấy học viên');
      }

      const client = await tx.client.findUnique({
        where: { id: dto.clientId },
        include: { user: true },
      });
      if (!client || client.isArchived) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      if (client.status !== 'Đang tập') {
        throw new BadRequestException(
          'Chỉ có thể đặt lịch cho học viên đang tập',
        );
      }
      if (
        !client.user ||
        client.user.role !== 'CLIENT' ||
        client.user.clientId !== client.id
      ) {
        throw new BadRequestException(
          'Học viên chưa có tài khoản liên kết hợp lệ',
        );
      }

      const scheduledSessions = await tx.session.count({
        where: {
          clientId: client.id,
          status: SESSION_STATUS.SCHEDULED,
        },
      });
      const remainingSessions = client.packageTotal - client.packageUsed;
      const availableToBook = remainingSessions - scheduledSessions;
      if (availableToBook <= 0) {
        throw new BadRequestException(
          `Học viên không còn buổi có thể đặt (còn ${remainingSessions} buổi chưa dùng, đã đặt ${scheduledSessions} buổi, có thể đặt thêm ${Math.max(availableToBook, 0)} buổi)`,
        );
      }

      await assertSlotBookable(
        tx,
        businessDate.normalizedDate,
        dto.time,
        'PT',
        undefined,
        now,
      );

      // Tiến độ hiển thị = số buổi đã hoàn thành thực tế (client mới sẽ là 0/24)
      const progressText = `Buổi ${client.packageUsed}/${client.packageTotal}`;

      let session;
      try {
        session = await tx.session.create({
          data: {
            clientId: client.id,
            // Các trường cũ chỉ ghi giá trị tuyệt đối sinh từ ngày chuẩn để tương thích API.
            dateLabel: businessDate.normalizedDate,
            sessionDate: canonicalDate,
            sessionDateCanonical: canonicalDate,
            reminderStatus: REMINDER_STATUS.NOT_REMINDED,
            time: dto.time,
            workoutType: dto.workoutType,
            exercises: dto.exercises ?? [],
            progressText,
            note: dto.note ?? '',
          },
        });
      } catch (error) {
        throwMappedConstraintError(error, {
          unique: 'Khung giờ này đã có học viên đặt',
          check: 'Dữ liệu buổi tập không hợp lệ',
        });
      }

      return {
        ...session,
        clientName: client.name,
        phone: client.phone,
        packageUsed: client.packageUsed,
        packageTotal: client.packageTotal,
      };
    });
  }

  // Hoàn thành buổi tập - toàn bộ kiểm tra/cập nhật trong một transaction.
  async complete(id: number, now: Date = new Date()) {
    return this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const initial = await tx.session.findUnique({ where: { id } });
      if (!initial) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }
      const lockedClient = await lockClientRow(tx, initial.clientId);
      if (!lockedClient) {
        throw new NotFoundException('Không tìm thấy học viên');
      }

      const session = await tx.session.findUnique({
        where: { id },
        include: { client: true },
      });
      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }

      if (session.status !== SESSION_STATUS.SCHEDULED) {
        if (session.status === SESSION_STATUS.COMPLETED) {
          throw new BadRequestException(
            'Buổi tập này đã được hoàn thành trước đó',
          );
        }
        throw new BadRequestException(
          'Không thể hoàn thành buổi tập đã hủy hoặc vắng mặt',
        );
      }

      if (session.client.isArchived) {
        throw new BadRequestException(
          'Không thể hoàn thành buổi tập của học viên đã bị lưu trữ',
        );
      }

      if (session.client.packageUsed >= session.client.packageTotal) {
        throw new BadRequestException('Gói tập đã hết buổi');
      }

      const sessionYmd = this.getSessionYmd(session);
      const timeRange = getSlotDateRange(sessionYmd, session.time);
      if (now.getTime() < timeRange.end.getTime()) {
        throw new BadRequestException(
          'Chưa thể hoàn thành buổi tập trước thời điểm kết thúc',
        );
      }

      const newPackageUsed = session.client.packageUsed + 1;
      const progressText = `Buổi ${newPackageUsed}/${session.client.packageTotal}`;

      // Conditional update: chỉ một request được chuyển Sắp tới -> Đã hoàn thành.
      const sessionUpdate = await tx.session.updateMany({
        where: { id, status: SESSION_STATUS.SCHEDULED },
        data: {
          status: SESSION_STATUS.COMPLETED,
          progressText,
        },
      });
      if (sessionUpdate.count !== 1) {
        throw new BadRequestException(
          'Buổi tập đã được xử lý trước đó',
        );
      }

      const newClientStatus =
        newPackageUsed >= session.client.packageTotal
          ? 'Hết hạn'
          : session.client.status;

      // lastWorkoutDate = ngày buổi tập đã hoàn thành muộn nhất, không phải thời điểm nhấn nút.
      const existingWorkoutYmd = session.client.lastWorkoutDate
        ? getVietnamDateFromInstant(session.client.lastWorkoutDate)
        : null;
      const nextLastWorkoutDate =
        !existingWorkoutYmd || sessionYmd > existingWorkoutYmd
          ? toPrismaDate(sessionYmd)
          : session.client.lastWorkoutDate;

      const clientUpdate = await tx.client.updateMany({
        where: {
          id: session.clientId,
          packageUsed: { lt: session.client.packageTotal },
        },
        data: {
          packageUsed: { increment: 1 },
          status: newClientStatus,
          lastWorkoutDate: nextLastWorkoutDate,
          lastInteractionAt: now,
        },
      });
      if (clientUpdate.count !== 1) {
        throw new BadRequestException('Gói tập đã hết buổi');
      }

      // Đồng bộ tiến độ hiển thị cho các buổi chưa kết thúc còn lại.
      await tx.session.updateMany({
        where: {
          clientId: session.clientId,
          id: { not: id },
          // Gồm cả giá trị legacy Cần nhắc lịch để đọc tương thích dữ liệu cũ.
          status: { in: [...SCHEDULED_COMPAT_STATUSES] },
        },
        data: { progressText },
      });

      // Đóng các yêu cầu đổi lịch PENDING liên quan trong cùng transaction.
      await invalidatePendingRescheduleRequests(
        tx,
        id,
        'Buổi tập đã hoàn thành',
        now,
      );

      await tx.interactionLog.create({
        data: {
          clientId: session.clientId,
          content: `PT đã xác nhận hoàn thành buổi tập ngày ${ymdToDisplayDate(sessionYmd)} (${session.time})`,
          nextAction: '',
          kind: 'SESSION_EVENT',
          eventType: 'SESSION_COMPLETED',
        },
      });

      const updatedSession = await tx.session.findUnique({ where: { id } });
      const updatedClient = await tx.client.findUnique({
        where: { id: session.clientId },
      });
      return { session: updatedSession, client: updatedClient };
    });
  }

  // Hủy buổi tập / ghi nhận vắng mặt theo đúng quy tắc thời gian.
  async cancel(id: number, dto: CancelSessionDto, now: Date = new Date()) {
    const targetStatus = dto.status ?? SESSION_STATUS.CANCELLED;
    if (
      targetStatus !== SESSION_STATUS.CANCELLED &&
      targetStatus !== SESSION_STATUS.ABSENT
    ) {
      throw new BadRequestException(
        'Trạng thái chỉ có thể là "Đã hủy" hoặc "Vắng mặt"',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const initial = await tx.session.findUnique({ where: { id } });
      if (!initial) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }
      const lockedClient = await lockClientRow(tx, initial.clientId);
      if (!lockedClient) {
        throw new NotFoundException('Không tìm thấy học viên');
      }

      const session = await tx.session.findUnique({ where: { id } });
      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }

      if (session.status === SESSION_STATUS.COMPLETED) {
        throw new BadRequestException(
          targetStatus === SESSION_STATUS.CANCELLED
            ? 'Không thể hủy buổi tập đã hoàn thành'
            : 'Không thể ghi nhận vắng mặt cho buổi tập đã hoàn thành',
        );
      }
      if (session.status !== SESSION_STATUS.SCHEDULED) {
        throw new BadRequestException(
          'Không thể thay đổi trạng thái buổi tập đã kết thúc',
        );
      }

      const sessionYmd = this.getSessionYmd(session);
      const timeRange = getSlotDateRange(sessionYmd, session.time);
      if (targetStatus === SESSION_STATUS.CANCELLED) {
        if (now.getTime() >= timeRange.start.getTime()) {
          throw new BadRequestException(
            'Không thể hủy buổi tập đã bắt đầu',
          );
        }
      } else if (now.getTime() < timeRange.end.getTime()) {
        throw new BadRequestException(
          'Chưa thể ghi nhận vắng mặt trước thời điểm kết thúc',
        );
      }

      const updateResult = await tx.session.updateMany({
        where: { id, status: SESSION_STATUS.SCHEDULED },
        data: { status: targetStatus },
      });
      if (updateResult.count !== 1) {
        throw new ConflictException('Buổi tập đã được xử lý trước đó');
      }

      await invalidatePendingRescheduleRequests(
        tx,
        id,
        targetStatus === SESSION_STATUS.CANCELLED
          ? 'Buổi tập đã bị hủy'
          : 'Buổi tập được ghi nhận vắng mặt',
        now,
      );

      return tx.session.findUnique({ where: { id } });
    });
  }

  // Nhắc lịch: chỉ đổi reminderStatus, ghi log một lần cho mỗi lần nhắc.
  async remind(id: number, now: Date = new Date()) {
    return this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const initial = await tx.session.findUnique({ where: { id } });
      if (!initial) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }
      const lockedClient = await lockClientRow(tx, initial.clientId);
      if (!lockedClient) {
        throw new NotFoundException('Không tìm thấy học viên');
      }

      const session = await tx.session.findUnique({ where: { id } });
      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }
      if (session.status !== SESSION_STATUS.SCHEDULED) {
        throw new BadRequestException(
          'Không thể nhắc lịch buổi tập đã kết thúc',
        );
      }

      const client = await tx.client.findUnique({
        where: { id: session.clientId },
      });
      if (!client || client.isArchived) {
        throw new BadRequestException(
          'Không thể nhắc lịch cho học viên đã bị lưu trữ',
        );
      }

      const sessionYmd = this.getSessionYmd(session);
      const timeRange = getSlotDateRange(sessionYmd, session.time);
      if (now.getTime() >= timeRange.start.getTime()) {
        throw new BadRequestException(
          'Không thể nhắc lịch buổi tập đã bắt đầu',
        );
      }

      // Idempotent: gửi lặp lại không tạo thêm log xác nhận nhắc lịch.
      if (session.reminderStatus === REMINDER_STATUS.REMINDED) {
        return session;
      }

      const updateResult = await tx.session.updateMany({
        where: {
          id,
          status: SESSION_STATUS.SCHEDULED,
          reminderStatus: REMINDER_STATUS.NOT_REMINDED,
        },
        data: { reminderStatus: REMINDER_STATUS.REMINDED },
      });
      if (updateResult.count !== 1) {
        const fresh = await tx.session.findUnique({ where: { id } });
        if (fresh?.reminderStatus === REMINDER_STATUS.REMINDED) {
          return fresh;
        }
        throw new ConflictException(
          'Không thể nhắc lịch buổi tập ở trạng thái hiện tại',
        );
      }

      await tx.interactionLog.create({
        data: {
          clientId: session.clientId,
          content: `PT xác nhận đã nhắc lịch buổi tập ngày ${ymdToDisplayDate(sessionYmd)} (${session.time})`,
          nextAction: '',
          kind: 'SYSTEM_EVENT',
          eventType: 'REMINDER_CONFIRMED',
        },
      });
      await tx.client.update({
        where: { id: session.clientId },
        data: { lastInteractionAt: now },
      });

      return tx.session.findUnique({ where: { id } });
    });
  }

  // Đổi lịch trực tiếp: kiểm tra trạng thái/thời gian/khung mới trong cùng transaction.
  async reschedule(id: number, dto: RescheduleSessionDto, now: Date = new Date()) {
    this.assertStandardSlot(dto.time);

    return this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const initial = await tx.session.findUnique({ where: { id } });
      if (!initial) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }
      const lockedClient = await lockClientRow(tx, initial.clientId);
      if (!lockedClient) {
        throw new NotFoundException('Không tìm thấy học viên');
      }

      const session = await tx.session.findUnique({
        where: { id },
        include: { client: true },
      });
      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }

      if (session.status !== SESSION_STATUS.SCHEDULED) {
        if (session.status === SESSION_STATUS.COMPLETED) {
          throw new BadRequestException(
            'Không thể đổi lịch buổi tập đã hoàn thành',
          );
        }
        throw new BadRequestException(
          'Không thể đổi lịch buổi tập đã kết thúc',
        );
      }
      if (session.client.isArchived) {
        throw new BadRequestException(
          'Không thể đổi lịch buổi tập của học viên đã bị lưu trữ',
        );
      }

      const oldYmd = this.getSessionYmd(session);
      const oldRange = getSlotDateRange(oldYmd, session.time);
      if (now.getTime() >= oldRange.start.getTime()) {
        throw new BadRequestException(
          'Không thể đổi lịch buổi tập đã bắt đầu',
        );
      }

      const businessDate = resolveBusinessDate(dto.dateLabel, now);
      if (businessDate.ymd === oldYmd && dto.time === session.time) {
        throw new BadRequestException(
          'Ngày giờ mới trùng với lịch cũ',
        );
      }
      const newRange = getSlotDateRange(businessDate.ymd, dto.time);
      if (newRange.start.getTime() <= now.getTime()) {
        throw new BadRequestException(
          'Khung giờ mới phải ở tương lai',
        );
      }

      // Kiểm tra khung giờ mới bằng Availability Engine (bỏ qua chính buổi đang đổi)
      await assertSlotBookable(
        tx,
        businessDate.normalizedDate,
        dto.time,
        'PT',
        id,
        now,
      );

      const canonicalDate = toPrismaDate(businessDate.ymd);
      let updateResult;
      try {
        updateResult = await tx.session.updateMany({
          where: { id, status: SESSION_STATUS.SCHEDULED },
          data: {
            dateLabel: businessDate.normalizedDate,
            sessionDate: canonicalDate,
            sessionDateCanonical: canonicalDate,
            time: dto.time,
            reminderStatus: REMINDER_STATUS.NOT_REMINDED,
          },
        });
      } catch (error) {
        throwMappedConstraintError(error, {
          unique: 'Khung giờ này đã có học viên đặt',
          check: 'Dữ liệu buổi tập không hợp lệ',
        });
      }
      if (updateResult.count !== 1) {
        throw new ConflictException('Buổi tập đã được xử lý trước đó');
      }

      // Đóng yêu cầu PENDING liên quan; không xóa cờ chờ liên hệ/Zalo của học viên.
      await invalidatePendingRescheduleRequests(
        tx,
        id,
        'Buổi tập đã được PT đổi lịch trực tiếp',
        now,
      );

      const updatedClient = await tx.client.update({
        where: { id: session.clientId },
        data: { lastInteractionAt: now },
      });
      const updatedSession = await tx.session.findUnique({ where: { id } });

      const confirmationMessage =
        `Chào ${session.client.name}, mình đã kiểm tra lịch trống và đổi buổi tập ` +
        `của bạn sang khung giờ ${dto.time} (${businessDate.normalizedDate}) nhé!`;

      return {
        session: updatedSession,
        client: updatedClient,
        confirmationMessage,
      };
    });
  }
}
