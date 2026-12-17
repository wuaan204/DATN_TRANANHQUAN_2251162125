// ============================================================
// Test Phase 1C/2 cho trạng thái nhắc lịch tách khỏi business status
// và phân loại ghi chú nội bộ.
// ============================================================
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend, statusOf } = require('../helpers/backend.cjs');

const { SessionsService } = loadBackend('sessions/sessions.service.js');
const { InteractionsService } = loadBackend('interactions/interactions.service.js');

const NOW = new Date('2099-06-15T03:00:00.000Z');
const FUTURE_DATE = new Date(Date.UTC(2099, 5, 20));

function makeRemindPrisma(status) {
  const state = {
    updateData: null,
    logs: [],
    clientUpdates: [],
    session: {
      id: 1,
      clientId: 5,
      status,
      reminderStatus: 'Chưa nhắc',
      sessionDateCanonical: FUTURE_DATE,
      time: '06:30 - 07:30',
    },
  };
  const tx = {
    $queryRawUnsafe: async (query) => {
      if (query.includes('pg_advisory_xact_lock')) return [];
      if (query.includes('FOR UPDATE')) return [{ id: 5 }];
      return [];
    },
    session: {
      findUnique: async () => ({ ...state.session }),
      updateMany: async (args) => {
        state.updateData = args.data;
        if (args.where.status && state.session.status !== args.where.status) {
          return { count: 0 };
        }
        state.session = { ...state.session, ...args.data };
        return { count: 1 };
      },
    },
    client: {
      findUnique: async () => ({ id: 5, isArchived: false }),
      update: async (args) => {
        state.clientUpdates.push(args.data);
        return { id: 5, ...args.data };
      },
    },
    interactionLog: {
      create: async (args) => {
        state.logs.push(args.data);
        return { id: 99, ...args.data };
      },
    },
  };
  return {
    state,
    prisma: { $transaction: async (callback) => callback(tx) },
  };
}

test('Nhắc lịch chỉ đổi reminderStatus, không đổi business status', async () => {
  const { prisma, state } = makeRemindPrisma('Sắp tới');
  const service = new SessionsService(prisma);

  const result = await service.remind(1, NOW);

  assert.deepEqual(state.updateData, { reminderStatus: 'Đã nhắc' });
  assert.equal('status' in state.updateData, false);
  assert.equal(result.status, 'Sắp tới');
  assert.equal(result.reminderStatus, 'Đã nhắc');
  assert.equal(state.logs.length, 1);
  assert.equal(state.logs[0].kind, 'SYSTEM_EVENT');
  assert.equal(state.logs[0].eventType, 'REMINDER_CONFIRMED');
});

test('Gửi lặp nhắc lịch không tạo thêm log xác nhận', async () => {
  const { prisma, state } = makeRemindPrisma('Sắp tới');
  const service = new SessionsService(prisma);

  await service.remind(1, NOW);
  const result = await service.remind(1, NOW);

  assert.equal(state.logs.length, 1);
  assert.equal(result.reminderStatus, 'Đã nhắc');
});

test('Không nhắc buổi tập có trạng thái legacy/không phải Sắp tới', async () => {
  const { prisma, state } = makeRemindPrisma('Cần nhắc lịch');
  const service = new SessionsService(prisma);

  await assert.rejects(
    service.remind(1, NOW),
    (error) => statusOf(error) === 400
  );
  assert.equal(state.updateData, null);
  assert.equal(state.logs.length, 0);
});

test('Ghi chú nội bộ được phân loại INTERNAL_NOTE và không cập nhật lastInteractionAt', async () => {
  let createdData = null;
  let clientUpdateCalled = false;
  const tx = {
    $queryRawUnsafe: async () => [{ id: 5 }],
    client: {
      findUnique: async () => ({ id: 5, isArchived: false }),
      findFirst: async () => ({ id: 5 }),
      update: async () => {
        clientUpdateCalled = true;
        return { id: 5 };
      },
    },
    interactionLog: {
      create: async (args) => {
        createdData = args.data;
        return { id: 99, ...args.data };
      },
    },
  };
  const service = new InteractionsService({
    $transaction: async (callback) => callback(tx),
  });

  await service.create({ clientId: 5, content: '  Ghi chú nội bộ  ' });

  assert.equal(createdData.kind, 'INTERNAL_NOTE');
  assert.equal(createdData.eventType, 'NOTE_CREATED');
  assert.equal(createdData.content, 'Ghi chú nội bộ');
  assert.equal(clientUpdateCalled, false);
});
