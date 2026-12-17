// ============================================================
// ClientsService - nghiệp vụ học viên (tầng Service, gọi Prisma trực tiếp)
// Phase 4: UC-01/UC-02, phone D14, mật khẩu khởi tạo D01,
// gia hạn gói, lưu trữ mềm D04/D15.
// ============================================================
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcryptjs';
import { calcInactiveDaysFromWorkout } from '../common/inactive-days';
import {
  DEFAULT_CLIENT_COUNT,
  seedDefaultClients,
} from '../common/seed-data';
import { PrismaService } from '../prisma/prisma.service';
import {
  acquireCalendarLock,
  lockClientRow,
  throwMappedConstraintError,
} from '../common/transaction-locks';
import { invalidatePendingRescheduleRequestsByClient } from '../common/session-invalidation';
import { normalizePhone } from '../common/phone';
import { generateInitialPassword } from '../common/password';
import {
  getSlotDateRange,
  fromPrismaDate,
} from '../sessions/date-utils';
import {
  SCHEDULED_COMPAT_STATUSES,
  SESSION_STATUS,
} from '../sessions/sessions.constants';
import { BULK_CLIENT_NOTE, buildBulkClients } from './bulk-clients';
import { ConfirmClientContactDto } from './dto/confirm-client-contact.dto';
import { CreateClientDto } from './dto/create-client.dto';
import { RenewClientPackageDto } from './dto/renew-client-package.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { ZaloWebhookDto } from './dto/zalo-webhook.dto';

const ALLOWED_CLIENT_UPDATE_FIELDS = new Set([
  'name',
  'phone',
  'goal',
  'status',
  'note',
]);

const ALLOWED_CLIENT_STATUSES = ['Đang tập', 'Tạm nghỉ', 'Hết hạn'];

type UpdateClientInput = UpdateClientDto & Record<string, unknown>;

@Injectable()
export class ClientsService {
  constructor(private readonly prisma: PrismaService) {}

  // ----- Helper: gắn inactiveDays theo ngày tập thực tế (D11) -----
  // lastWorkoutDate nếu đã có lịch sử hoàn thành; nếu chưa từng tập dùng createdAt.
  private withInactiveDays<
    T extends {
      lastWorkoutDate?: Date | null;
      createdAt?: Date;
      lastInteractionAt?: Date;
    },
  >(client: T, now: Date = new Date()) {
    return {
      ...client,
      inactiveDays: calcInactiveDaysFromWorkout(
        client.lastWorkoutDate ?? null,
        client.createdAt ?? client.lastInteractionAt ?? now,
        now,
      ),
    };
  }

  private buildPackageSummary(
    client: { packageTotal: number; packageUsed: number },
    scheduledSessions: number,
  ) {
    return {
      remainingSessions: Math.max(0, client.packageTotal - client.packageUsed),
      scheduledSessions,
      availableToBook: Math.max(
        0,
        client.packageTotal - client.packageUsed - scheduledSessions,
      ),
    };
  }

  private async attachPackageSummaries<
    T extends {
      id: number;
      packageTotal: number;
      packageUsed: number;
      lastWorkoutDate?: Date | null;
      createdAt?: Date;
      lastInteractionAt?: Date;
    },
  >(clients: T[], now: Date = new Date()) {
    if (clients.length === 0) return [];
    const counts = await this.prisma.session.groupBy({
      by: ['clientId'],
      where: {
        clientId: { in: clients.map((client) => client.id) },
        status: SESSION_STATUS.SCHEDULED,
      },
      _count: { _all: true },
    });
    const countByClient = new Map<number, number>(
      counts.map((item) => [item.clientId, item._count._all]),
    );
    return clients.map((client) => ({
      ...this.withInactiveDays(client, now),
      ...this.buildPackageSummary(
        client,
        countByClient.get(client.id) ?? 0,
      ),
    }));
  }

  // ----- Helper: tìm học viên chưa lưu trữ, ném 404 nếu không có -----
  private async findClientOrFail(id: number) {
    const client = await this.prisma.client.findFirst({
      where: { id, isArchived: false },
    });
    if (!client) {
      throw new NotFoundException('Không tìm thấy học viên');
    }
    return client;
  }

  // Lấy danh sách học viên: mặc định chưa lưu trữ; archived=true -> đã lưu trữ.
  // Ưu tiên khách đang chờ trả lời Zalo, sau đó mới theo thời gian cập nhật.
  async findAll(options: { archived?: boolean; now?: Date } = {}) {
    const now = options.now ?? new Date();
    const clients = await this.prisma.client.findMany({
      where: { isArchived: options.archived === true },
      orderBy: [{ hasUnreadZalo: 'desc' }, { updatedAt: 'desc' }],
    });

    return this.attachPackageSummaries(clients, now);
  }

  // Chi tiết học viên kèm lịch sử tập luyện / InBody / ghi chú.
  // Cho phép xem lịch sử hồ sơ đã lưu trữ (isArchived = true) nhưng chỉ PT.
  async findOne(id: number, now: Date = new Date()) {
    const client = await this.prisma.client.findUnique({
      where: { id },
      include: {
        sessions: {
          orderBy: [{ sessionDateCanonical: 'desc' }, { time: 'desc' }],
        },
        inBodyRecords: {
          orderBy: [{ measuredAt: 'desc' }, { id: 'desc' }],
        },
        interactionLogs: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        },
      },
    });

    if (!client) {
      throw new NotFoundException('Không tìm thấy học viên');
    }

    const scheduledSessions = await this.prisma.session.count({
      where: { clientId: id, status: SESSION_STATUS.SCHEDULED },
    });
    return {
      ...this.withInactiveDays(client, now),
      ...this.buildPackageSummary(client, scheduledSessions),
    };
  }

  // Tạo học viên mới + tài khoản CLIENT liên kết trong cùng transaction.
  // Mật khẩu khởi tạo ngẫu nhiên chỉ trả về đúng một lần trong response tạo.
  async create(dto: CreateClientDto) {
    const name = (dto.name ?? '').trim();
    if (!name) {
      throw new BadRequestException('Tên học viên không được để trống');
    }
    const goal = (dto.goal ?? '').trim();
    if (!goal) {
      throw new BadRequestException('Mục tiêu không được để trống');
    }
    const phone = normalizePhone(dto.phone);
    const packageTotal = dto.packageTotal === undefined ? 24 : dto.packageTotal;
    if (!Number.isInteger(packageTotal) || packageTotal < 1) {
      throw new BadRequestException(
        'Tổng số buổi phải là số nguyên lớn hơn 0',
      );
    }

    const initialPassword = generateInitialPassword();
    const passwordHash = await hash(initialPassword, 10);

    let client;
    try {
      client = await this.prisma.$transaction(async (tx) => {
        // Kiểm tra duy nhất trên cả Client.phone và User.phone
        // (bao gồm tài khoản PT và học viên đã lưu trữ)
        const existingClient = await tx.client.findUnique({
          where: { phone },
        });
        if (existingClient) {
          throw new ConflictException('Số điện thoại đã tồn tại trong hệ thống');
        }
        const existingUser = await tx.user.findUnique({
          where: { phone },
        });
        if (existingUser) {
          throw new ConflictException(
            'Số điện thoại đã được dùng cho tài khoản khác',
          );
        }

        const created = await tx.client.create({
          data: {
            name,
            phone,
            goal,
            packageTotal,
            // Các trường này luôn cố định khi tạo mới
            packageUsed: 0,
            status: 'Đang tập',
            isArchived: false,
            note: (dto.note ?? '').trim(),
          },
        });

        await tx.user.create({
          data: {
            phone: created.phone,
            passwordHash,
            name: created.name,
            role: 'CLIENT',
            clientId: created.id,
          },
        });

        return created;
      });
    } catch (error) {
      throwMappedConstraintError(error, {
        unique: 'Số điện thoại đã tồn tại trong hệ thống',
        check: 'Dữ liệu học viên không hợp lệ',
      });
    }

    return {
      ...this.withInactiveDays(client),
      initialPassword,
    };
  }

  // Kiểm tra field không được phép cập nhật trực tiếp qua PATCH hồ sơ
  private assertAllowedUpdateFields(dto: UpdateClientInput) {
    const forbidden = Object.keys(dto || {}).filter(
      (key) =>
        !ALLOWED_CLIENT_UPDATE_FIELDS.has(key) &&
        (dto as Record<string, unknown>)[key] !== undefined,
    );
    if (forbidden.length > 0) {
      throw new BadRequestException(
        `Không được phép cập nhật trực tiếp: ${forbidden.join(', ')}`,
      );
    }
  }

  // Cập nhật thông tin cơ bản - whitelist field, đồng bộ Client + User cùng transaction
  async update(id: number, dto: UpdateClientDto) {
    const input = (dto ?? {}) as UpdateClientInput;
    this.assertAllowedUpdateFields(input);

    const nextName =
      input.name !== undefined ? String(input.name).trim() : undefined;
    if (input.name !== undefined && !nextName) {
      throw new BadRequestException('Tên học viên không được để trống');
    }
    const nextGoal =
      input.goal !== undefined ? String(input.goal).trim() : undefined;
    if (input.goal !== undefined && !nextGoal) {
      throw new BadRequestException('Mục tiêu không được để trống');
    }
    const nextPhone =
      input.phone !== undefined ? normalizePhone(input.phone) : undefined;
    const nextStatus =
      input.status !== undefined ? String(input.status) : undefined;
    if (nextStatus !== undefined && !ALLOWED_CLIENT_STATUSES.includes(nextStatus)) {
      throw new BadRequestException('Trạng thái không hợp lệ');
    }
    const nextNote =
      input.note !== undefined ? String(input.note).trim() : undefined;

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        await acquireCalendarLock(tx);

        const locked = await lockClientRow(tx, id);
        if (!locked) {
          throw new NotFoundException('Không tìm thấy học viên');
        }
        const client = await tx.client.findUnique({ where: { id } });
        if (!client) {
          throw new NotFoundException('Không tìm thấy học viên');
        }
        if (client.isArchived) {
          throw new BadRequestException(
            'Không thể cập nhật hồ sơ học viên đã lưu trữ',
          );
        }

        // Không cho dùng chức năng sửa hồ sơ để chuyển sang Đang tập khi gói đã hết buổi
        if (
          nextStatus === 'Đang tập' &&
          client.packageUsed >= client.packageTotal
        ) {
          throw new BadRequestException(
            'Không thể chuyển sang Đang tập khi gói tập đã hết buổi. Vui lòng gia hạn gói tập.',
          );
        }

        if (nextPhone !== undefined && nextPhone !== client.phone) {
          const duplicateClient = await tx.client.findUnique({
            where: { phone: nextPhone },
          });
          if (duplicateClient && duplicateClient.id !== id) {
            throw new ConflictException(
              'Số điện thoại đã tồn tại trong hệ thống',
            );
          }

          const linkedUser = await tx.user.findUnique({
            where: { clientId: id },
          });
          const duplicateUser = await tx.user.findUnique({
            where: { phone: nextPhone },
          });
          if (duplicateUser && duplicateUser.id !== linkedUser?.id) {
            throw new ConflictException(
              'Số điện thoại đã được dùng cho tài khoản khác',
            );
          }
        }

        const clientData: Record<string, unknown> = {};
        if (nextName !== undefined) clientData.name = nextName;
        if (nextPhone !== undefined) clientData.phone = nextPhone;
        if (nextGoal !== undefined) clientData.goal = nextGoal;
        if (nextStatus !== undefined) clientData.status = nextStatus;
        if (nextNote !== undefined) clientData.note = nextNote;

        const saved = await tx.client.update({
          where: { id },
          data: clientData,
        });

        // Đồng bộ tài khoản đăng nhập liên kết (không tự tạo mới nếu thiếu)
        const userData: Record<string, unknown> = {};
        if (nextPhone !== undefined) userData.phone = nextPhone;
        if (nextName !== undefined) userData.name = nextName;
        if (Object.keys(userData).length > 0) {
          await tx.user.updateMany({
            where: { clientId: id },
            data: userData,
          });
        }

        return saved;
      });

      return this.withInactiveDays(updated);
    } catch (error) {
      throwMappedConstraintError(error, {
        unique: 'Số điện thoại đã tồn tại trong hệ thống',
        check: 'Dữ liệu học viên hoặc gói tập không hợp lệ',
      });
    }
  }

  // Gia hạn gói tập: chỉ cộng thêm packageTotal, giữ nguyên mọi dữ liệu khác
  async renew(id: number, dto: RenewClientPackageDto) {
    const additionalSessions = dto?.additionalSessions;
    if (
      !Number.isInteger(additionalSessions) ||
      (additionalSessions as number) <= 0
    ) {
      throw new BadRequestException(
        'Số buổi mua thêm phải là số nguyên dương',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const locked = await lockClientRow(tx, id);
      if (!locked) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      const client = await tx.client.findUnique({ where: { id } });
      if (!client) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      if (client.isArchived) {
        throw new BadRequestException(
          'Không thể gia hạn gói tập của học viên đã lưu trữ',
        );
      }

      const data: Record<string, unknown> = {
        packageTotal: { increment: additionalSessions },
      };
      // Hết hạn -> Đang tập nếu sau gia hạn còn buổi; Tạm nghỉ giữ nguyên
      if (
        client.status === 'Hết hạn' &&
        client.packageTotal + (additionalSessions as number) >
          client.packageUsed
      ) {
        data.status = 'Đang tập';
      }

      return tx.client.update({
        where: { id },
        data,
      });
    });

    return this.withInactiveDays(updated);
  }

  // Xóa mềm (lưu trữ): kiểm tra buổi đang diễn ra/quá giờ, hủy buổi tương lai,
  // đóng toàn bộ yêu cầu PENDING và giữ nguyên lịch sử + gói tập.
  async remove(id: number, now: Date = new Date()) {
    return this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const locked = await lockClientRow(tx, id);
      if (!locked) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      const client = await tx.client.findUnique({ where: { id } });
      if (!client) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      if (client.isArchived) {
        throw new BadRequestException('Học viên đã bị lưu trữ');
      }

      const scheduledSessions = await tx.session.findMany({
        where: {
          clientId: id,
          status: { in: [...SCHEDULED_COMPAT_STATUSES] },
        },
        orderBy: [{ sessionDateCanonical: 'asc' }, { time: 'asc' }],
      });

      const affectedSessions: Array<Record<string, unknown>> = [];
      const futureSessionIds: number[] = [];

      for (const session of scheduledSessions) {
        const ymd = fromPrismaDate(session.sessionDateCanonical);
        let range: { start: Date; end: Date } | null = null;
        try {
          if (ymd) range = getSlotDateRange(ymd, session.time);
        } catch {
          range = null;
        }

        if (!ymd || !range) {
          affectedSessions.push({
            id: session.id,
            clientId: session.clientId,
            dateLabel: session.dateLabel,
            sessionDateCanonical: ymd,
            time: session.time,
            workoutType: session.workoutType,
            status: session.status,
            reason: 'Không xác định được ngày/khung giờ buổi tập',
          });
          continue;
        }

        if (now.getTime() >= range.start.getTime()) {
          const reason =
            now.getTime() < range.end.getTime()
              ? 'Buổi tập đang diễn ra, chưa thể lưu trữ'
              : 'Buổi tập đã qua giờ kết thúc nhưng chưa ghi nhận kết quả';
          affectedSessions.push({
            id: session.id,
            clientId: session.clientId,
            dateLabel: session.dateLabel,
            sessionDateCanonical: ymd,
            time: session.time,
            workoutType: session.workoutType,
            status: session.status,
            reason,
          });
          continue;
        }

        futureSessionIds.push(session.id);
      }

      if (affectedSessions.length > 0) {
        throw new ConflictException({
          message:
            'Không thể lưu trữ học viên: còn buổi tập đang diễn ra hoặc quá giờ chưa xử lý',
          affectedSessions,
        });
      }

      await tx.client.update({
        where: { id },
        data: { isArchived: true },
      });

      let cancelledFutureSessions = 0;
      if (futureSessionIds.length > 0) {
        const cancelResult = await tx.session.updateMany({
          where: {
            id: { in: futureSessionIds },
            clientId: id,
            status: { in: [...SCHEDULED_COMPAT_STATUSES] },
          },
          data: { status: SESSION_STATUS.CANCELLED },
        });
        cancelledFutureSessions = cancelResult.count;
      }

      const invalidatedPendingRequests =
        await invalidatePendingRescheduleRequestsByClient(
          tx,
          id,
          'Học viên đã bị lưu trữ',
          now,
        );

      return {
        success: true,
        message: 'Đã lưu trữ học viên thành công',
        clientId: id,
        cancelledFutureSessions,
        invalidatedPendingRequests,
      };
    });
  }

  // Giả lập webhook Zalo (demo): tạo yêu cầu liên hệ mới giống UC-07.
  // Không dùng cho Zalo OA thật; vẫn giữ transaction + revision tăng đúng 1.
  async handleZaloWebhook(id: number, dto: ZaloWebhookDto, now: Date = new Date()) {
    const content = (dto?.messageText ?? '').trim();
    if (!content) {
      throw new BadRequestException('Nội dung tin nhắn không được để trống');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const locked = await lockClientRow(tx, id);
      if (!locked) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      const client = await tx.client.findUnique({ where: { id } });
      if (!client) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      if (client.isArchived) {
        throw new BadRequestException(
          'Không thể tạo yêu cầu liên hệ cho học viên đã lưu trữ',
        );
      }

      const saved = await tx.client.update({
        where: { id },
        data: {
          hasUnreadZalo: true,
          lastZaloMessage: content,
          lastZaloTime: now.toISOString(),
          lastInteractionAt: now,
          zaloRevision: { increment: 1 },
        },
      });

      await tx.interactionLog.create({
        data: {
          clientId: id,
          content: `Khách nhắn Zalo: ${content}`,
          nextAction: '',
          kind: 'CLIENT_CONTACT',
          eventType: 'CONTACT_SENT',
          createdAt: now,
        },
      });

      return saved;
    });

    return this.withInactiveDays(updated, now);
  }

  // PT xác nhận đã liên hệ theo đúng zaloRevision đang xem (D12)
  async markZaloContacted(
    id: number,
    dto: ConfirmClientContactDto,
    now: Date = new Date(),
  ) {
    const confirmedRevision = dto?.zaloRevision;
    if (!Number.isInteger(confirmedRevision) || confirmedRevision < 0) {
      throw new BadRequestException('zaloRevision không hợp lệ');
    }

    const outcome = await this.prisma.$transaction(async (tx) => {
      const locked = await lockClientRow(tx, id);
      if (!locked) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      const client = await tx.client.findUnique({ where: { id } });
      if (!client) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      if (client.isArchived) {
        throw new BadRequestException(
          'Không thể xác nhận liên hệ cho học viên đã lưu trữ',
        );
      }

      // Đã xác nhận trước đó với đúng revision mới nhất -> idempotent, không log trùng
      if (!client.hasUnreadZalo) {
        if (
          client.lastZaloMessage &&
          client.zaloRevision === confirmedRevision
        ) {
          return { client, alreadyConfirmed: true };
        }
        throw new ConflictException({
          message:
            'Không có yêu cầu liên hệ đang chờ hoặc phiên bản yêu cầu đã thay đổi',
          code: 'ZALO_REVISION_CONFLICT',
          currentZaloRevision: client.zaloRevision,
        });
      }

      if (client.zaloRevision !== confirmedRevision) {
        throw new ConflictException({
          message:
            'Có yêu cầu liên hệ mới. Vui lòng tải lại dữ liệu trước khi xác nhận.',
          code: 'ZALO_REVISION_CONFLICT',
          currentZaloRevision: client.zaloRevision,
        });
      }

      const updateResult = await tx.client.updateMany({
        where: {
          id,
          isArchived: false,
          hasUnreadZalo: true,
          zaloRevision: confirmedRevision,
        },
        data: {
          hasUnreadZalo: false,
          lastInteractionAt: now,
        },
      });
      if (updateResult.count !== 1) {
        throw new ConflictException({
          message:
            'Có yêu cầu liên hệ mới. Vui lòng tải lại dữ liệu trước khi xác nhận.',
          code: 'ZALO_REVISION_CONFLICT',
          currentZaloRevision: client.zaloRevision,
        });
      }

      await tx.interactionLog.create({
        data: {
          clientId: id,
          content: `PT đã xác nhận liên hệ Zalo (yêu cầu #${confirmedRevision})`,
          nextAction: '',
          kind: 'CLIENT_CONTACT',
          eventType: 'CONTACT_CONFIRMED',
          createdAt: now,
        },
      });

      const updated = await tx.client.findUnique({ where: { id } });
      return { client: updated!, alreadyConfirmed: false };
    });

    return {
      ...this.withInactiveDays(outcome.client, now),
      alreadyConfirmed: outcome.alreadyConfirmed,
    };
  }

  // Sinh 500 học viên mẫu để test khả năng xử lý dữ liệu lớn (demo).
  async seedBulkClients() {
    const result = await this.prisma.client.createMany({
      data: buildBulkClients(500),
      skipDuplicates: true,
    });

    // Dùng mật khẩu ngẫu nhiên cho lô dữ liệu demo, không dùng mật khẩu mặc định chung
    const passwordHash = await hash(generateInitialPassword(16), 10);
    const clientsWithoutUser = await this.prisma.client.findMany({
      where: { note: BULK_CLIENT_NOTE, user: { is: null } },
      select: { id: true, phone: true, name: true },
    });

    if (clientsWithoutUser.length > 0) {
      await this.prisma.user.createMany({
        data: clientsWithoutUser.map((client) => ({
          phone: client.phone,
          passwordHash,
          name: client.name,
          role: 'CLIENT',
          clientId: client.id,
        })),
        skipDuplicates: true,
      });
    }

    const totalClients = await this.prisma.client.count({
      where: { isArchived: false },
    });

    return { inserted: result.count, totalClients };
  }

  // Reset demo: xóa học viên mẫu (theo nhãn note) rồi khôi phục 5 học viên gốc
  async resetDemoData() {
    const deleted = await this.prisma.client.deleteMany({
      where: { note: BULK_CLIENT_NOTE },
    });

    await seedDefaultClients(this.prisma);

    const totalClients = await this.prisma.client.count({
      where: { isArchived: false },
    });

    return {
      deleted: deleted.count,
      restored: DEFAULT_CLIENT_COUNT,
      totalClients,
    };
  }
}
