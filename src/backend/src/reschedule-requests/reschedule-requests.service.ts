// ============================================================
// RescheduleRequestsService - luồng học viên xin đổi lịch, PT duyệt/từ chối
// Phase 3: UC-05, UC-06 với transaction/locking và kiểm tra hiệu lực đầy đủ.
// ============================================================
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { JwtUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { assertSlotBookable } from '../sessions/slot-availability';
import {
  acquireCalendarLock,
  lockClientRow,
  lockRescheduleRequestRow,
  lockSessionRow,
  throwMappedConstraintError,
} from '../common/transaction-locks';
import { invalidatePendingRescheduleRequestById } from '../common/session-invalidation';
import { getRescheduleRequestInvalidReason } from '../common/reschedule-validity';
import {
  fromPrismaDate,
  getSlotDateRange,
  resolveBusinessDate,
  toPrismaDate,
  ymdToDisplayDate,
} from '../sessions/date-utils';
import {
  REMINDER_STATUS,
  SESSION_STATUS,
  STANDARD_TIME_SLOTS,
} from '../sessions/sessions.constants';
import { CreateRescheduleRequestDto } from './dto/create-reschedule-request.dto';
import { ResolveRescheduleRequestDto } from './dto/resolve-reschedule-request.dto';
import { RejectRescheduleRequestDto } from './dto/reject-reschedule-request.dto';

@Injectable()
export class RescheduleRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  // ----- Helper: lấy clientId từ JWT (không tin clientId do client gửi) -----
  private requireClientId(user: JwtUser): number {
    if (!user.clientId) {
      throw new ForbiddenException('Tài khoản chưa liên kết hồ sơ học viên');
    }
    return user.clientId;
  }

  private assertStandardSlot(time: string): void {
    if (!STANDARD_TIME_SLOTS.includes(time)) {
      throw new BadRequestException('Khung giờ không hợp lệ');
    }
  }

  private async markInvalidated(
    tx: Parameters<typeof invalidatePendingRescheduleRequestById>[0],
    requestId: number,
    reason: string,
    now: Date,
  ) {
    const changed = await invalidatePendingRescheduleRequestById(
      tx,
      requestId,
      reason,
      now,
    );
    const request = await tx.rescheduleRequest.findUnique({
      where: { id: requestId },
    });
    return { changed, request };
  }

  // ----- CLIENT: gửi yêu cầu đổi lịch cho buổi tập của chính mình -----
  async create(
    user: JwtUser,
    dto: CreateRescheduleRequestDto,
    now: Date = new Date(),
  ) {
    if (user.role !== 'CLIENT') {
      throw new ForbiddenException(
        'Chỉ học viên được gửi yêu cầu đổi lịch',
      );
    }
    const clientId = this.requireClientId(user);

    this.assertStandardSlot(dto.requestedTime);
    const requestedDate = resolveBusinessDate(dto.requestedDateLabel, now);
    const requestedCanonical = toPrismaDate(requestedDate.ymd);
    const requestedRange = getSlotDateRange(
      requestedDate.ymd,
      dto.requestedTime,
    );
    if (requestedRange.start.getTime() <= now.getTime()) {
      throw new BadRequestException(
        'Ngày giờ mong muốn phải ở tương lai',
      );
    }
    const reason = (dto.reason ?? '').trim();

    return this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const lockedClient = await lockClientRow(tx, clientId);
      if (!lockedClient) {
        throw new NotFoundException('Không tìm thấy hồ sơ học viên');
      }
      const client = await tx.client.findUnique({
        where: { id: clientId },
        include: { user: true },
      });
      if (!client) {
        throw new NotFoundException('Không tìm thấy hồ sơ học viên');
      }
      if (client.isArchived) {
        throw new ForbiddenException('Học viên đã bị lưu trữ');
      }
      if (client.status !== 'Đang tập') {
        throw new BadRequestException(
          'Chỉ học viên đang tập được gửi yêu cầu đổi lịch',
        );
      }
      if (
        !client.user ||
        client.user.role !== 'CLIENT' ||
        client.user.clientId !== client.id
      ) {
        throw new BadRequestException(
          'Hồ sơ học viên chưa có tài khoản liên kết hợp lệ',
        );
      }

      const lockedSession = await lockSessionRow(tx, dto.sessionId);
      if (!lockedSession) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }
      const session = await tx.session.findUnique({
        where: { id: dto.sessionId },
      });
      // Không tìm thấy HOẶC buổi tập của người khác -> cùng trả 404 để không lộ dữ liệu
      if (!session || session.clientId !== clientId) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }
      if (session.status !== SESSION_STATUS.SCHEDULED) {
        throw new BadRequestException(
          'Không thể đổi lịch buổi tập đã kết thúc',
        );
      }

      const originalSessionDate = session.sessionDateCanonical;
      const originalYmd = fromPrismaDate(originalSessionDate);
      if (!originalYmd) {
        throw new BadRequestException(
          'Buổi tập chưa có ngày chuẩn để tạo yêu cầu đổi lịch',
        );
      }
      const originalRange = getSlotDateRange(originalYmd, session.time);
      if (now.getTime() >= originalRange.start.getTime()) {
        throw new BadRequestException(
          'Không thể đổi lịch buổi tập đã bắt đầu',
        );
      }
      if (
        requestedDate.ymd === originalYmd &&
        dto.requestedTime === session.time
      ) {
        throw new BadRequestException(
          'Ngày giờ mới trùng với lịch cũ',
        );
      }

      // Kiểm tra khung giờ mong muốn; bỏ qua chính buổi tập đang đổi.
      await assertSlotBookable(
        tx,
        requestedDate.normalizedDate,
        dto.requestedTime,
        'CLIENT',
        session.id,
        now,
      );

      // Mỗi buổi tối đa một yêu cầu PENDING; unique index là lớp bảo vệ cuối.
      const pending = await tx.rescheduleRequest.findFirst({
        where: { sessionId: session.id, status: 'PENDING' },
      });
      if (pending) {
        throw new ConflictException(
          'Buổi tập này đã có yêu cầu đổi lịch đang chờ xử lý',
        );
      }

      try {
        return await tx.rescheduleRequest.create({
          data: {
            sessionId: session.id,
            clientId,
            requestedDate: requestedCanonical,
            requestedDateLabel: requestedDate.normalizedDate,
            originalSessionDate,
            originalTime: session.time,
            requestedTime: dto.requestedTime,
            reason,
            status: 'PENDING',
          },
          include: {
            session: {
              select: {
                id: true,
                dateLabel: true,
                sessionDateCanonical: true,
                time: true,
                workoutType: true,
                status: true,
                reminderStatus: true,
              },
            },
          },
        });
      } catch (error) {
        throwMappedConstraintError(error, {
          unique: 'Buổi tập này đã có yêu cầu đổi lịch đang chờ xử lý',
          check: 'Dữ liệu yêu cầu đổi lịch không hợp lệ',
        });
      }
    });
  }

  // ----- Danh sách yêu cầu: PT thấy tất cả, CLIENT chỉ thấy của mình -----
  async findAll(user: JwtUser, now: Date = new Date()) {
    const where =
      user.role === 'CLIENT' ? { clientId: this.requireClientId(user) } : {};

    const loadRequestsWithRelations = async (
      tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
      whereInput: { clientId?: number },
    ) => {
      // Không dùng include quan hệ bắt buộc để tránh lỗi inconsistent result
      // khi fixture bị xóa đồng thời trong test/cleanup.
      const rows = await tx.rescheduleRequest.findMany({ where: whereInput });
      if (rows.length === 0) return [];

      const clientIds = [...new Set(rows.map((item) => item.clientId))];
      const sessionIds = [...new Set(rows.map((item) => item.sessionId))];
      const clients = await tx.client.findMany({
        where: { id: { in: clientIds } },
        select: {
          id: true,
          name: true,
          phone: true,
          status: true,
          isArchived: true,
        },
      });
      const sessions = await tx.session.findMany({
        where: { id: { in: sessionIds } },
        select: {
          id: true,
          clientId: true,
          dateLabel: true,
          sessionDateCanonical: true,
          time: true,
          workoutType: true,
          status: true,
          reminderStatus: true,
        },
      });
      const clientById = new Map(clients.map((item) => [item.id, item]));
      const sessionById = new Map(sessions.map((item) => [item.id, item]));
      return rows
        .map((request) => {
          const client = clientById.get(request.clientId);
          const session = sessionById.get(request.sessionId);
          if (!client || !session) return null;
          return { ...request, client, session };
        })
        .filter(
          (
            item,
          ): item is (typeof rows)[number] & {
            client: (typeof clients)[number];
            session: (typeof sessions)[number];
          } => item !== null,
        );
    };

    const requests = await this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const initial = await loadRequestsWithRelations(tx, where);

      let invalidatedAny = false;
      for (const request of initial) {
        if (request.status !== 'PENDING') continue;
        const invalidReason = getRescheduleRequestInvalidReason(
          request,
          request.session,
          request.client,
          now,
        );
        if (invalidReason) {
          await this.markInvalidated(tx, request.id, invalidReason, now);
          invalidatedAny = true;
        }
      }

      if (!invalidatedAny) return initial;
      return loadRequestsWithRelations(tx, where);
    });

    return requests
      .map(({ client, session, ...rest }) => ({
        ...rest,
        session,
        client: {
          id: client.id,
          name: client.name,
          phone: client.phone,
        },
      }))
      .sort((a, b) => {
        const aPending = a.status === 'PENDING';
        const bPending = b.status === 'PENDING';
        if (aPending !== bPending) return aPending ? -1 : 1;
        return b.createdAt.getTime() - a.createdAt.getTime();
      });
  }

  // ----- PT duyệt: đổi lịch thật trong transaction nguyên tử -----
  async approve(
    id: number,
    dto: ResolveRescheduleRequestDto,
    now: Date = new Date(),
  ) {
    const outcome = await this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const initial = await tx.rescheduleRequest.findUnique({
        where: { id },
      });
      if (!initial) {
        throw new NotFoundException('Không tìm thấy yêu cầu đổi lịch');
      }
      if (initial.status !== 'PENDING') {
        if (initial.status === 'INVALIDATED') {
          throw new BadRequestException('Yêu cầu này đã hết hiệu lực');
        }
        throw new BadRequestException('Yêu cầu này đã được xử lý trước đó');
      }

      const lockedClient = await lockClientRow(tx, initial.clientId);
      if (!lockedClient) {
        const marked = await this.markInvalidated(
          tx,
          id,
          'Không tìm thấy hồ sơ học viên',
          now,
        );
        return {
          kind: 'invalidated' as const,
          request: marked.request,
          reason: 'Không tìm thấy hồ sơ học viên',
        };
      }
      const lockedSession = await lockSessionRow(tx, initial.sessionId);
      if (!lockedSession) {
        const marked = await this.markInvalidated(
          tx,
          id,
          'Buổi tập gốc không còn tồn tại',
          now,
        );
        return {
          kind: 'invalidated' as const,
          request: marked.request,
          reason: 'Buổi tập gốc không còn tồn tại',
        };
      }
      await lockRescheduleRequestRow(tx, id);

      const request = await tx.rescheduleRequest.findUnique({ where: { id } });
      if (!request) {
        throw new NotFoundException('Không tìm thấy yêu cầu đổi lịch');
      }
      if (request.status !== 'PENDING') {
        if (request.status === 'INVALIDATED') {
          throw new BadRequestException('Yêu cầu này đã hết hiệu lực');
        }
        throw new BadRequestException('Yêu cầu này đã được xử lý trước đó');
      }

      const session = await tx.session.findUnique({
        where: { id: request.sessionId },
      });
      const client = await tx.client.findUnique({
        where: { id: request.clientId },
        include: { user: true },
      });

      const invalidReason = getRescheduleRequestInvalidReason(
        request,
        session,
        client,
        now,
      );
      if (invalidReason) {
        const marked = await this.markInvalidated(
          tx,
          id,
          invalidReason,
          now,
        );
        return {
          kind: 'invalidated' as const,
          request: marked.request,
          reason: invalidReason,
        };
      }

      // Từ đây client/session chắc chắn tồn tại (getInvalidReason đã kiểm tra).
      const validClient = client!;
      const validSession = session!;
      if (validClient.status !== 'Đang tập') {
        throw new BadRequestException(
          'Chỉ có thể duyệt yêu cầu cho học viên đang tập',
        );
      }
      if (
        !validClient.user ||
        validClient.user.role !== 'CLIENT' ||
        validClient.user.clientId !== validClient.id
      ) {
        throw new BadRequestException(
          'Học viên chưa có tài khoản liên kết hợp lệ',
        );
      }

      const requestedYmd = fromPrismaDate(request.requestedDate);
      if (!requestedYmd) {
        const marked = await this.markInvalidated(
          tx,
          id,
          'Ngày giờ mong muốn không hợp lệ',
          now,
        );
        return {
          kind: 'invalidated' as const,
          request: marked.request,
          reason: 'Ngày giờ mong muốn không hợp lệ',
        };
      }
      const requestedDate = ymdToDisplayDate(requestedYmd);
      const requestedCanonical = toPrismaDate(requestedYmd);

      // Nếu khung giờ mới bị chiếm: exception làm rollback transaction,
      // yêu cầu giữ nguyên PENDING và buổi tập không đổi.
      await assertSlotBookable(
        tx,
        requestedDate,
        request.requestedTime,
        'PT',
        request.sessionId,
        now,
      );

      const sessionUpdate = await tx.session.updateMany({
        where: { id: request.sessionId, status: SESSION_STATUS.SCHEDULED },
        data: {
          // Giữ đồng bộ trường legacy từ ngày chuẩn.
          dateLabel: requestedDate,
          sessionDate: requestedCanonical,
          sessionDateCanonical: requestedCanonical,
          time: request.requestedTime,
          status: SESSION_STATUS.SCHEDULED,
          reminderStatus: REMINDER_STATUS.NOT_REMINDED,
        },
      });
      if (sessionUpdate.count !== 1) {
        throw new ConflictException(
          'Buổi tập gốc đã thay đổi, không thể duyệt yêu cầu',
        );
      }

      const requestUpdate = await tx.rescheduleRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'APPROVED',
          ptNote: (dto.ptNote ?? '').trim(),
        },
      });
      if (requestUpdate.count !== 1) {
        throw new ConflictException(
          'Yêu cầu này đã được xử lý trước đó',
        );
      }

      await tx.interactionLog.create({
        data: {
          clientId: request.clientId,
          content: `PT đã duyệt đổi lịch buổi tập sang ${request.requestedTime} (${requestedDate})`,
          nextAction: '',
          kind: 'SESSION_EVENT',
          eventType: 'RESCHEDULE_APPROVED',
        },
      });

      const updatedSession = await tx.session.findUnique({
        where: { id: validSession.id },
      });
      const updatedRequest = await tx.rescheduleRequest.findUnique({
        where: { id },
      });
      return {
        kind: 'approved' as const,
        request: updatedRequest,
        session: updatedSession,
      };
    });

    if (outcome.kind === 'invalidated') {
      throw new ConflictException({
        message: `Yêu cầu đổi lịch không còn hiệu lực: ${outcome.reason}`,
        reason: outcome.reason,
        requestId: outcome.request?.id,
        status: 'INVALIDATED',
      });
    }
    return { request: outcome.request, session: outcome.session };
  }

  // ----- PT từ chối: giữ nguyên lịch cũ, lưu lý do phản hồi bắt buộc -----
  async reject(
    id: number,
    dto: RejectRescheduleRequestDto,
    now: Date = new Date(),
  ) {
    const ptNote = (dto?.ptNote ?? '').trim();
    if (!ptNote) {
      throw new BadRequestException('Vui lòng nhập lý do từ chối');
    }

    const outcome = await this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const initial = await tx.rescheduleRequest.findUnique({
        where: { id },
      });
      if (!initial) {
        throw new NotFoundException('Không tìm thấy yêu cầu đổi lịch');
      }
      if (initial.status !== 'PENDING') {
        if (initial.status === 'INVALIDATED') {
          throw new BadRequestException('Yêu cầu này đã hết hiệu lực');
        }
        throw new BadRequestException('Yêu cầu này đã được xử lý trước đó');
      }

      const lockedClient = await lockClientRow(tx, initial.clientId);
      if (!lockedClient) {
        const marked = await this.markInvalidated(
          tx,
          id,
          'Không tìm thấy hồ sơ học viên',
          now,
        );
        return {
          kind: 'invalidated' as const,
          request: marked.request,
          reason: 'Không tìm thấy hồ sơ học viên',
        };
      }
      const lockedSession = await lockSessionRow(tx, initial.sessionId);
      if (!lockedSession) {
        const marked = await this.markInvalidated(
          tx,
          id,
          'Buổi tập gốc không còn tồn tại',
          now,
        );
        return {
          kind: 'invalidated' as const,
          request: marked.request,
          reason: 'Buổi tập gốc không còn tồn tại',
        };
      }
      await lockRescheduleRequestRow(tx, id);

      const request = await tx.rescheduleRequest.findUnique({ where: { id } });
      if (!request) {
        throw new NotFoundException('Không tìm thấy yêu cầu đổi lịch');
      }
      if (request.status !== 'PENDING') {
        if (request.status === 'INVALIDATED') {
          throw new BadRequestException('Yêu cầu này đã hết hiệu lực');
        }
        throw new BadRequestException('Yêu cầu này đã được xử lý trước đó');
      }

      const session = await tx.session.findUnique({
        where: { id: request.sessionId },
      });
      const client = await tx.client.findUnique({
        where: { id: request.clientId },
      });
      const invalidReason = getRescheduleRequestInvalidReason(
        request,
        session,
        client,
        now,
      );
      if (invalidReason) {
        const marked = await this.markInvalidated(
          tx,
          id,
          invalidReason,
          now,
        );
        return {
          kind: 'invalidated' as const,
          request: marked.request,
          reason: invalidReason,
        };
      }

      // Không cần kiểm tra khung giờ mong muốn còn trống khi từ chối.
      const requestUpdate = await tx.rescheduleRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'REJECTED',
          ptNote,
        },
      });
      if (requestUpdate.count !== 1) {
        throw new ConflictException(
          'Yêu cầu này đã được xử lý trước đó',
        );
      }

      await tx.interactionLog.create({
        data: {
          clientId: request.clientId,
          content: `PT đã từ chối yêu cầu đổi lịch buổi tập. Lý do: ${ptNote}`,
          nextAction: '',
          kind: 'SESSION_EVENT',
          eventType: 'RESCHEDULE_REJECTED',
        },
      });

      return {
        kind: 'rejected' as const,
        request: await tx.rescheduleRequest.findUnique({ where: { id } }),
      };
    });

    if (outcome.kind === 'invalidated') {
      throw new ConflictException({
        message: `Yêu cầu đổi lịch không còn hiệu lực: ${outcome.reason}`,
        reason: outcome.reason,
        requestId: outcome.request?.id,
        status: 'INVALIDATED',
      });
    }
    return outcome.request;
  }
}
