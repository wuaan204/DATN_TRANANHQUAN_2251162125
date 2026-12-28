// ============================================================
// Unit tests nhanh cho nghiệp vụ Phase 2 (fake Prisma)
// Các test PostgreSQL thật cho nghiệp vụ nằm ở tests/integration/phase2-*.test.cjs
// ============================================================
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  loadBackend,
  statusOf,
  daysAgo,
  ALL_SLOTS,
} = require('../helpers/backend.cjs');

const { SessionsService } = loadBackend('sessions/sessions.service.js');
const { DashboardService } = loadBackend('dashboard/dashboard.service.js');
const { WorkScheduleService } = loadBackend('work-schedule/work-schedule.service.js');
const { calcInactiveDays } = loadBackend('common/inactive-days.js');

const NOW = new Date('2099-06-15T03:00:00.000Z');
const PAST_DATE = new Date(Date.UTC(2099, 5, 10)); // 10/06/2099

function sessionFixture(overrides = {}) {
  return {
    id: 10,
    clientId: 1,
    status: 'Sắp tới',
    progressText: 'Buổi 2/24',
    sessionDateCanonical: PAST_DATE,
    time: '06:30 - 07:30',
    reminderStatus: 'Chưa nhắc',
    client: {
      id: 1,
      name: 'Học viên A',
      packageUsed: 2,
      packageTotal: 24,
      status: 'Đang tập',
      isArchived: false,
      lastWorkoutDate: null,
    },
    ...overrides,
  };
}

function makeLifecyclePrisma(sessionInput = sessionFixture()) {
  let session = JSON.parse(JSON.stringify(sessionInput));
  session.sessionDateCanonical = new Date(session.sessionDateCanonical);
  if (session.client.lastWorkoutDate) {
    session.client.lastWorkoutDate = new Date(session.client.lastWorkoutDate);
  }
  const state = {
    txCalls: 0,
    sessionUpdates: [],
    clientUpdates: [],
    progressSync: null,
    invalidations: [],
    logs: [],
    clientUpdate: null,
  };

  const tx = {
    $queryRawUnsafe: async (query) => {
      if (query.includes('pg_advisory_xact_lock')) return [];
      if (query.includes('FOR UPDATE')) return [{ id: session.clientId }];
      return [];
    },
    session: {
      findUnique: async () => ({ ...session, client: { ...session.client } }),
      updateMany: async (args) => {
        if (typeof args.where.id === 'number' && typeof args.where.status === 'string') {
          if (session.status !== args.where.status) return { count: 0 };
          session = { ...session, ...args.data };
          state.sessionUpdates.push(args);
          return { count: 1 };
        }
        state.progressSync = args;
        return { count: 1 };
      },
    },
    client: {
      findUnique: async () => ({ ...session.client }),
      updateMany: async (args) => {
        if (
          args.where.packageUsed &&
          !(session.client.packageUsed < session.client.packageTotal)
        ) {
          return { count: 0 };
        }
        const increment =
          args.data.packageUsed && typeof args.data.packageUsed === 'object'
            ? args.data.packageUsed.increment
            : 0;
        session.client = {
          ...session.client,
          packageUsed: session.client.packageUsed + increment,
          ...args.data,
          packageUsedValue: undefined,
        };
        // Giữ giá trị số thực tế cho assertion
        session.client.packageUsed = Number(
          sessionInput.client.packageUsed +
            (args.data.packageUsed && args.data.packageUsed.increment
              ? args.data.packageUsed.increment
              : 0)
        );
        state.clientUpdate = args;
        state.clientUpdates.push(args);
        return { count: 1 };
      },
      update: async (args) => {
        session.client = { ...session.client, ...args.data };
        state.clientUpdate = args;
        return { ...session.client };
      },
    },
    rescheduleRequest: {
      updateMany: async (args) => {
        state.invalidations.push(args);
        return { count: 0 };
      },
    },
    interactionLog: {
      create: async (args) => {
        state.logs.push(args.data);
        return { id: 1, ...args.data };
      },
    },
  };

  const prisma = {
    $transaction: async (callback) => {
      state.txCalls += 1;
      return callback(tx);
    },
  };
  return { prisma, state, getSession: () => session };
}

test('calcInactiveDays làm tròn xuống và không trả số âm', () => {
  assert.equal(calcInactiveDays(daysAgo(7)), 7);
  assert.equal(calcInactiveDays(daysAgo(10)), 10);
  assert.equal(calcInactiveDays(new Date(Date.now() + 86_400_000)), 0);
  assert.equal(calcInactiveDays(new Date().toISOString()), 0);
});

test('Hoàn thành buổi trừ đúng 1 buổi, ghi log và đóng PENDING', async () => {
  const { prisma, state, getSession } = makeLifecyclePrisma();
  const service = new SessionsService(prisma);

  const result = await service.complete(10, NOW);

  assert.equal(state.txCalls, 1);
  assert.equal(getSession().status, 'Đã hoàn thành');
  assert.equal(getSession().progressText, 'Buổi 3/24');
  assert.equal(result.client.packageUsed, 3);
  assert.equal(state.sessionUpdates[0].data.status, 'Đã hoàn thành');
  assert.equal(state.clientUpdate.data.packageUsed.increment, 1);
  assert.equal(state.progressSync.where.clientId, 1);
  assert.equal(state.progressSync.where.id.not, 10);
  assert.deepEqual(state.progressSync.where.status.in, ['Sắp tới', 'Cần nhắc lịch']);
  assert.equal(state.progressSync.data.progressText, 'Buổi 3/24');
  assert.equal(state.invalidations.length, 1);
  assert.equal(state.invalidations[0].data.status, 'INVALIDATED');
  assert.equal(state.logs.length, 1);
  assert.equal(state.logs[0].eventType, 'SESSION_COMPLETED');
});

test('Hoàn thành buổi lần 2 bị chặn 400 và không ghi dữ liệu', async () => {
  const { prisma, state } = makeLifecyclePrisma(
    sessionFixture({ status: 'Đã hoàn thành' })
  );
  const service = new SessionsService(prisma);

  await assert.rejects(
    service.complete(10, NOW),
    (error) =>
      statusOf(error) === 400 &&
      /đã được hoàn thành trước đó/.test(error.message)
  );
  assert.equal(state.sessionUpdates.length, 0);
  assert.equal(state.clientUpdates.length, 0);
});

test('Hoàn thành buổi không tồn tại trả 404', async () => {
  const prisma = {
    $transaction: async (callback) =>
      callback({
        $queryRawUnsafe: async () => [],
        session: { findUnique: async () => null },
      }),
  };
  const service = new SessionsService(prisma);
  await assert.rejects(
    service.complete(999, NOW),
    (error) => statusOf(error) === 404
  );
});

test("Dùng hết gói thì trạng thái học viên tự chuyển 'Hết hạn' và lastWorkoutDate theo ngày buổi", async () => {
  const { prisma, state, getSession } = makeLifecyclePrisma(
    sessionFixture({
      client: {
        id: 1,
        name: 'Học viên A',
        packageUsed: 23,
        packageTotal: 24,
        status: 'Đang tập',
        isArchived: false,
        lastWorkoutDate: null,
      },
    })
  );
  const service = new SessionsService(prisma);

  await service.complete(10, NOW);

  assert.equal(getSession().client.packageUsed, 24);
  assert.equal(state.clientUpdate.data.status, 'Hết hạn');
  assert.equal(
    state.clientUpdate.data.lastWorkoutDate.toISOString(),
    PAST_DATE.toISOString()
  );
});

test('Không hoàn thành trước giờ bắt đầu, trong buổi hoặc trước kết thúc 1 giây; không đổi dữ liệu', async () => {
  // Buổi 14:00-15:00 giờ Việt Nam ngày 10/06/2099 = 07:00-08:00 UTC.
  const sessionDate = new Date(Date.UTC(2099, 5, 10));
  const slot = '14:00 - 15:00';
  const start = new Date('2099-06-10T07:00:00.000Z');
  const end = new Date('2099-06-10T08:00:00.000Z');
  const { prisma, state, getSession } = makeLifecyclePrisma(
    sessionFixture({
      sessionDateCanonical: sessionDate,
      time: slot,
    })
  );
  const service = new SessionsService(prisma);

  const rejectedTimes = [
    new Date(start.getTime() - 1000), // trước giờ bắt đầu
    new Date(start.getTime() + 30 * 60 * 1000), // trong thời gian diễn ra
    new Date(end.getTime() - 1000), // trước kết thúc 1 giây
  ];

  for (const at of rejectedTimes) {
    await assert.rejects(
      service.complete(10, at),
      (error) =>
        statusOf(error) === 400 &&
        /Chưa thể hoàn thành buổi tập trước thời điểm kết thúc/.test(
          error.message
        )
    );
    assert.equal(getSession().status, 'Sắp tới');
    assert.equal(getSession().client.packageUsed, 2);
    assert.equal(state.sessionUpdates.length, 0);
    assert.equal(state.clientUpdates.length, 0);
    assert.equal(state.progressSync, null);
    assert.equal(state.invalidations.length, 0);
    assert.equal(state.logs.length, 0);
  }
});

test('Hoàn thành đúng thời điểm kết thúc theo UTC+7 được phép', async () => {
  const sessionDate = new Date(Date.UTC(2099, 5, 10));
  const { prisma, state, getSession } = makeLifecyclePrisma(
    sessionFixture({
      sessionDateCanonical: sessionDate,
      time: '14:00 - 15:00',
    })
  );
  const service = new SessionsService(prisma);

  // 15:00 giờ Việt Nam = 08:00 UTC.
  const result = await service.complete(
    10,
    new Date('2099-06-10T08:00:00.000Z')
  );

  assert.equal(getSession().status, 'Đã hoàn thành');
  assert.equal(result.client.packageUsed, 3);
  assert.equal(state.sessionUpdates.length, 1);
  assert.equal(state.clientUpdate.data.packageUsed.increment, 1);
});

test('Hoàn thành sau thời điểm kết thúc được phép', async () => {
  const sessionDate = new Date(Date.UTC(2099, 5, 10));
  const { prisma, getSession } = makeLifecyclePrisma(
    sessionFixture({
      sessionDateCanonical: sessionDate,
      time: '14:00 - 15:00',
    })
  );
  const service = new SessionsService(prisma);

  const result = await service.complete(
    10,
    new Date('2099-06-10T08:00:01.000Z')
  );

  assert.equal(getSession().status, 'Đã hoàn thành');
  assert.equal(result.client.packageUsed, 3);
});

test('Không hoàn thành buổi của học viên đã lưu trữ dù đã quá giờ kết thúc', async () => {
  const { prisma, state, getSession } = makeLifecyclePrisma(
    sessionFixture({
      client: {
        id: 1,
        name: 'Học viên A',
        packageUsed: 2,
        packageTotal: 24,
        status: 'Đang tập',
        isArchived: true,
        lastWorkoutDate: null,
      },
    })
  );
  const service = new SessionsService(prisma);

  await assert.rejects(
    service.complete(10, NOW),
    (error) =>
      statusOf(error) === 400 &&
      /học viên đã bị lưu trữ/.test(error.message)
  );
  assert.equal(getSession().status, 'Sắp tới');
  assert.equal(state.sessionUpdates.length, 0);
  assert.equal(state.clientUpdates.length, 0);
  assert.equal(state.logs.length, 0);
});

test('Không hoàn thành buổi đã hủy hoặc vắng mặt', async () => {
  for (const status of ['Đã hủy', 'Vắng mặt']) {
    const { prisma } = makeLifecyclePrisma(sessionFixture({ status }));
    const service = new SessionsService(prisma);
    await assert.rejects(
      service.complete(10, NOW),
      (error) => statusOf(error) === 400
    );
  }
});

test('Hoàn thành muộn buổi cũ hơn không lùi lastWorkoutDate', async () => {
  const laterDate = new Date(Date.UTC(2099, 5, 15));
  const { prisma, state } = makeLifecyclePrisma(
    sessionFixture({
      client: {
        id: 1,
        name: 'Học viên A',
        packageUsed: 2,
        packageTotal: 24,
        status: 'Đang tập',
        isArchived: false,
        lastWorkoutDate: laterDate,
      },
    })
  );
  const service = new SessionsService(prisma);
  await service.complete(10, NOW);
  assert.equal(
    state.clientUpdate.data.lastWorkoutDate.toISOString(),
    laterDate.toISOString()
  );
});

test('Không thể hủy buổi tập đã hoàn thành', async () => {
  const { prisma } = makeLifecyclePrisma(
    sessionFixture({ status: 'Đã hoàn thành' })
  );
  const service = new SessionsService(prisma);

  await assert.rejects(
    service.cancel(10, { status: 'Đã hủy' }, NOW),
    (error) =>
      statusOf(error) === 400 &&
      /Không thể hủy buổi tập đã hoàn thành/.test(error.message)
  );
});

test('Hủy hợp lệ trước khi bắt đầu và đóng PENDING', async () => {
  const future = sessionFixture({
    sessionDateCanonical: new Date(Date.UTC(2099, 5, 20)),
  });
  const { prisma, state, getSession } = makeLifecyclePrisma(future);
  const service = new SessionsService(prisma);

  await service.cancel(10, { status: 'Đã hủy' }, NOW);
  assert.equal(getSession().status, 'Đã hủy');
  assert.equal(state.invalidations.length, 1);
});

test('Không hủy sau khi bắt đầu; không ghi vắng trước khi kết thúc', async () => {
  const future = sessionFixture({
    sessionDateCanonical: new Date(Date.UTC(2099, 5, 20)),
  });
  const { prisma } = makeLifecyclePrisma(future);
  const service = new SessionsService(prisma);
  const afterStart = new Date('2099-06-20T00:00:00.000Z'); // 06:30 VN -> đã bắt đầu

  await assert.rejects(
    service.cancel(10, { status: 'Đã hủy' }, afterStart),
    (error) => statusOf(error) === 400
  );
  await assert.rejects(
    service.cancel(10, { status: 'Vắng mặt' }, NOW),
    (error) => statusOf(error) === 400
  );
});

// ------------------------------------------------------------
// Dashboard: cảnh báo vắng >= 7 ngày
// ------------------------------------------------------------
function makeDashboardPrisma(clients, pendingRequests = []) {
  const tx = {
    $queryRawUnsafe: async () => [{ acquired: true }],
    session: {
      findMany: async ({ where }) => {
        if (where.id && where.id.in) {
          return pendingRequests.map((item) => ({
            id: item.sessionId,
            clientId: item.session.clientId,
            status: item.session.status,
            sessionDateCanonical: item.session.sessionDateCanonical,
            time: item.session.time,
          }));
        }
        return [];
      },
    },
    client: {
      findMany: async ({ where }) => {
        if (where.id && where.id.in) {
          return pendingRequests.map((item) => ({
            id: item.clientId,
            isArchived: item.client.isArchived,
          }));
        }
        return [];
      },
    },
    rescheduleRequest: {
      findMany: async () => pendingRequests,
      updateMany: async () => ({ count: 0 }),
      count: async () => pendingRequests.length,
    },
  };
  return {
    client: {
      count: async ({ where }) => {
        assert.equal(where.isArchived, false);
        if (!where.status) return 5;
        if (where.status === 'Đang tập') return 2;
        if (where.status === 'Tạm nghỉ') return 1;
        if (where.status === 'Hết hạn') return 2;
        return 0;
      },
      findMany: async ({ where }) => {
        if (where.id && where.id.in) {
          return [{ id: 99, name: 'Học viên A', phone: '0901000001' }];
        }
        assert.equal(where.isArchived, false);
        if (where.hasUnreadZalo === true) {
          return [
            {
              ...clients[0],
              hasUnreadZalo: true,
              lastZaloMessage: 'Cần hỗ trợ',
              lastZaloTime: '2099-06-15T02:00:00.000Z',
              zaloRevision: 3,
            },
          ];
        }
        assert.equal(where.status, 'Đang tập');
        return clients;
      },
    },
    session: {
      count: async ({ where }) => {
        assert.equal(where.status.not, 'Đã hủy');
        return 6;
      },
      findMany: async ({ where }) => {
        assert.equal(where.status.not, 'Đã hủy');
        return [
          {
            id: 1,
            clientId: 99,
            dateLabel: 'Hôm nay',
            time: '06:30 - 07:30',
            status: 'Sắp tới',
          },
        ];
      },
    },
    inBodyRecord: {
      count: async ({ where }) => {
        assert.equal(where.client.isArchived, false);
        return 17;
      },
    },
    rescheduleRequest: {
      findMany: async () => pendingRequests,
      updateMany: async () => ({ count: 0 }),
      count: async () => pendingRequests.length,
    },
    $transaction: async (callback) => callback(tx),
  };
}

test("Dashboard chỉ cảnh báo khách 'Đang tập' chưa tập từ 7 ngày theo ngày tập/createdAt", async () => {
  const NOW = new Date('2099-06-15T03:00:00.000Z');
  const clients = [
    {
      id: 1,
      name: 'Vắng 8 ngày',
      status: 'Đang tập',
      lastWorkoutDate: new Date('2099-06-07T00:00:00.000Z'),
      createdAt: new Date('2099-01-01T00:00:00.000Z'),
      // Ghi chú/xác nhận liên hệ hôm nay không được làm mất cảnh báo
      lastInteractionAt: new Date('2099-06-15T00:00:00.000Z'),
    },
    {
      id: 2,
      name: 'Vắng 7 ngày',
      status: 'Đang tập',
      lastWorkoutDate: new Date('2099-06-08T00:00:00.000Z'),
      createdAt: new Date('2099-01-01T00:00:00.000Z'),
      lastInteractionAt: new Date('2099-06-15T00:00:00.000Z'),
    },
    {
      id: 3,
      name: 'Mới tập 6 ngày trước',
      status: 'Đang tập',
      lastWorkoutDate: new Date('2099-06-09T00:00:00.000Z'),
      createdAt: new Date('2099-01-01T00:00:00.000Z'),
      lastInteractionAt: new Date('2099-06-15T00:00:00.000Z'),
    },
    {
      id: 4,
      name: 'Chưa từng tập - mới tạo 2 ngày',
      status: 'Đang tập',
      lastWorkoutDate: null,
      createdAt: new Date('2099-06-13T00:00:00.000Z'),
      lastInteractionAt: new Date('2099-06-15T00:00:00.000Z'),
    },
  ];
  const pendingRequests = [1, 2, 3].map((id) => ({
    id,
    sessionId: id,
    clientId: 1,
    status: 'PENDING',
    requestedDate: new Date('2099-07-01T00:00:00.000Z'),
    requestedTime: '06:30 - 07:30',
    originalSessionDate: new Date('2099-07-02T00:00:00.000Z'),
    originalTime: '06:30 - 07:30',
    session: {
      id,
      clientId: 1,
      status: 'Sắp tới',
      sessionDateCanonical: new Date('2099-07-02T00:00:00.000Z'),
      time: '06:30 - 07:30',
    },
    client: { id: 1, isArchived: false },
  }));
  const service = new DashboardService(
    makeDashboardPrisma(clients, pendingRequests)
  );
  const summary = await service.getSummary(NOW);

  assert.deepEqual(
    summary.inactiveClients.map((client) => client.name),
    ['Vắng 8 ngày', 'Vắng 7 ngày']
  );
  assert.deepEqual(
    summary.inactiveClients.map((client) => client.inactiveDays),
    [8, 7]
  );
  assert.equal(summary.pendingRescheduleCount, 3);
  assert.equal(summary.totalClients, 5);
  assert.equal(summary.activeClients, 2);
  assert.equal(summary.sessionsThisWeek, 6);
  assert.equal(summary.todaySessions[0].clientName, 'Học viên A');
  assert.equal(summary.unreadZaloCount, 1);
  assert.equal(summary.contactRequests[0].zaloRevision, 3);
});

// ------------------------------------------------------------
// Work schedule
// ------------------------------------------------------------
function fullWeek(overrides = {}) {
  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    isWorking: dayOfWeek !== 0,
    activeSlots: dayOfWeek === 0 ? [] : [...ALL_SLOTS],
    ...overrides,
  }));
}

test('Cập nhật lịch làm việc đòi đúng 7 thứ, ném 400 nếu thiếu/trùng', async () => {
  const service = new WorkScheduleService({
    $transaction: async () => {
      throw new Error('không được ghi khi dữ liệu sai');
    },
  });

  await assert.rejects(
    service.update({ schedules: fullWeek().slice(0, 6) }),
    (error) =>
      statusOf(error) === 400 &&
      /Mỗi thứ từ T2 đến CN phải xuất hiện đúng 1 lần/.test(error.message)
  );

  const duplicate = fullWeek();
  duplicate[6].dayOfWeek = 1;
  await assert.rejects(
    service.update({ schedules: duplicate }),
    (error) => statusOf(error) === 400
  );
});

test('Cập nhật hợp lệ upsert đủ 7 dòng trong một transaction', async () => {
  let upserts = 0;
  const rows = fullWeek().map((row) => ({ id: row.dayOfWeek + 1, ...row }));
  const tx = {
    $queryRawUnsafe: async () => [],
    session: { findMany: async () => [] },
    client: { findMany: async () => [] },
    workSchedule: {
      upsert: async (args) => {
        assert.ok(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].includes(args.create.dayLabel));
        upserts += 1;
        return { id: args.where.dayOfWeek + 1, ...args.create };
      },
      findMany: async () => rows,
    },
  };
  const presma = { $transaction: async (callback) => callback(tx) };
  const service = new WorkScheduleService(presma);

  const result = await service.update({ schedules: fullWeek() }, NOW);

  assert.equal(upserts, 7);
  assert.deepEqual(
    result.map((row) => row.dayOfWeek),
    [1, 2, 3, 4, 5, 6, 0]
  );
});

test('Chặn trùng ngày + giờ trả 409 với thông báo quen thuộc', async () => {
  const tx = {
    $queryRawUnsafe: async () => [],
    blockedSlot: {
      findMany: async () => [
        { id: 1, normalizedDate: '25/12/2026', time: 'ALL' },
      ],
    },
  };
  const prisma = { $transaction: async (callback) => callback(tx) };
  const service = new WorkScheduleService(prisma);

  await assert.rejects(
    service.createBlockedSlot(
      { dateLabel: '25/12/2026', time: 'ALL', reason: '' },
      NOW
    ),
    (error) =>
      statusOf(error) === 409 &&
      error.message === 'Ngày hoặc khung giờ này đã được chặn trước đó'
  );
});

test('Chặn ngày dùng lý do mặc định khi lý do rỗng', async () => {
  const tx = {
    $queryRawUnsafe: async () => [],
    blockedSlot: {
      findMany: async () => [],
      create: async (args) => ({ id: 5, ...args.data }),
    },
    session: { findMany: async () => [] },
    client: { findMany: async () => [] },
  };
  const prisma = { $transaction: async (callback) => callback(tx) };
  const service = new WorkScheduleService(prisma);

  const result = await service.createBlockedSlot(
    { dateLabel: '25/12/2026', time: 'ALL', reason: '   ' },
    NOW
  );

  assert.equal(result.normalizedDate, '25/12/2026');
  assert.equal(result.reason, 'PT bận / Nghỉ');
});
