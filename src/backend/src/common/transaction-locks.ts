// ============================================================
// Helper nền tảng cho transaction/concurrency Phase 1D.
// - Khóa advisory theo transaction (cùng connection với nghiệp vụ).
// - Khóa dòng Client bằng SELECT ... FOR UPDATE.
// - Conditional update chỉ chấp nhận đúng 1 bản ghi bị tác động.
// - Chuyển lỗi constraint PostgreSQL thành lỗi HTTP phù hợp.
// ============================================================
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

// Khóa toàn cục cho lịch (MVP một PT); dùng transaction-scoped advisory lock.
export const CALENDAR_ADVISORY_LOCK_KEY = 864200117;

// Lấy khóa lịch trong transaction hiện tại. Bắt buộc truyền tx để khóa
// nằm trên đúng connection thực hiện nghiệp vụ, không lấy trên connection khác.
export async function acquireCalendarLock(
  tx: Prisma.TransactionClient,
): Promise<void> {
  await tx.$queryRawUnsafe(
    'SELECT pg_advisory_xact_lock($1::bigint)::text AS lock_result',
    CALENDAR_ADVISORY_LOCK_KEY,
  );
}

// Khóa dòng Client trong transaction; trả về null nếu không tồn tại.
export async function lockClientRow(
  tx: Prisma.TransactionClient,
  clientId: number,
): Promise<{ id: number } | null> {
  const rows = await tx.$queryRawUnsafe<Array<{ id: number }>>(
    'SELECT "id" FROM "Client" WHERE "id" = $1 FOR UPDATE',
    clientId,
  );
  return rows[0] ?? null;
}

export async function lockSessionRow(
  tx: Prisma.TransactionClient,
  sessionId: number,
): Promise<{ id: number } | null> {
  const rows = await tx.$queryRawUnsafe<Array<{ id: number }>>(
    'SELECT "id" FROM "Session" WHERE "id" = $1 FOR UPDATE',
    sessionId,
  );
  return rows[0] ?? null;
}

export async function lockRescheduleRequestRow(
  tx: Prisma.TransactionClient,
  requestId: number,
): Promise<{ id: number } | null> {
  const rows = await tx.$queryRawUnsafe<Array<{ id: number }>>(
    'SELECT "id" FROM "RescheduleRequest" WHERE "id" = $1 FOR UPDATE',
    requestId,
  );
  return rows[0] ?? null;
}

// Thực thi conditional update (updateMany) và yêu cầu đúng 1 bản ghi thay đổi.
export async function updateOneConditional(
  operation: Promise<{ count: number }>,
  conflictMessage = 'Dữ liệu đã thay đổi hoặc không còn ở trạng thái hợp lệ',
): Promise<void> {
  const result = await operation;
  if (result.count !== 1) {
    throw new ConflictException(conflictMessage);
  }
}

function getPostgresSqlState(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  const message = error.message || '';
  const match = /(?:PostgresError\s*\{\s*code:\s*["']|code:\s*["'])(\d{5})/.exec(
    message,
  );
  if (match) return match[1];
  if (message.includes('violates check constraint')) return '23514';
  if (message.includes('violates not-null constraint')) return '23502';
  if (message.includes('duplicate key value violates unique constraint')) {
    return '23505';
  }
  return null;
}

export function isUniqueConstraintError(error: unknown): boolean {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    return true;
  }
  return getPostgresSqlState(error) === '23505';
}

export function isCheckConstraintError(error: unknown): boolean {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === 'P2004' || error.code === 'P2011')
  ) {
    return true;
  }
  const state = getPostgresSqlState(error);
  return state === '23514' || state === '23502';
}

export type ConstraintErrorMessages = {
  unique?: string;
  check?: string;
  foreignKey?: string;
};

// Chuyển lỗi constraint DB thành 409/400 thân thiện, không lộ SQL thô.
// Lỗi không phải constraint được ném lại nguyên trạng để không che lỗi hệ thống.
export function throwMappedConstraintError(
  error: unknown,
  messages: ConstraintErrorMessages = {},
): never {
  if (isUniqueConstraintError(error)) {
    throw new ConflictException(
      messages.unique ?? 'Dữ liệu bị trùng hoặc xung đột với thao tác đồng thời',
    );
  }

  const state = getPostgresSqlState(error);
  if (isCheckConstraintError(error)) {
    throw new BadRequestException(
      messages.check ?? 'Dữ liệu không thỏa mãn ràng buộc hợp lệ',
    );
  }
  if (
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2003') ||
    state === '23503'
  ) {
    throw new BadRequestException(
      messages.foreignKey ?? 'Dữ liệu liên kết không hợp lệ',
    );
  }

  throw error;
}
