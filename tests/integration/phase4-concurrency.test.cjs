// ============================================================
// Phase 4 — PostgreSQL concurrency tests trên 2 kết nối thật
// Nhóm E: tạo/update trùng SĐT, gia hạn đồng thời, archive đồng thời
// với tạo buổi / gửi yêu cầu / duyệt / gia hạn / hoàn thành.
// Kiểm tra trạng thái cuối trực tiếp trong PostgreSQL TEST.
// ============================================================
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend, statusOf } = require('../helpers/backend.cjs');
const {
  loadTestConfig,
  createTestPrisma,
  assertTestDbReady,
  makeUniquePhone,
} = require('../helpers/test-db.cjs');

const config = loadTestConfig();

if (!config) {
  test(
    'Phase 4 PostgreSQL concurrency tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const { ClientsService } = loadBackend('clients/clients.service.js');
  const { SessionsService } = loadBackend('sessions/sessions.service.js');
  const { RescheduleRequestsService } = loadBackend(
    'reschedule-requests/reschedule-requests.service.js'
  );
  const dateUtils = loadBackend('sessions/date-utils.js');
  const { STANDARD_TIME_SLOTS } = loadBackend('sessions/sessions.constants.js');

  const NOW = new Date('2099-06-15T03:00:00.000Z'); // 10:00 15/06/2099 giờ VN
  const ARCHIVE_NOW = new Date('2099-06-15T07:30:00.000Z'); // 14:30 giờ VN
  const NOTE_PREFIX = 'PHASE4C_TEST';
  const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  let prismaA;
  let prismaB;
  let schedulesChanged = false;

  function display(ymd) {
    return dateUtils.ymdToDisplayDate(ymd);
  }

  async function ensureAllActiveSchedules() {
    const rows = await prismaA.workSchedule.findMany();
    const allActive =
      rows.length === 7 &&
      rows.every(
        (row) =>
          row.isWorking &&
          Array.isArray(row.activeSlots) &&
          row.activeSlots.length === STANDARD_TIME_SLOTS.length
      );
    if (allActive) return;
    for (let day = 0; day <= 6; day += 1) {
      await prismaA.workSchedule.upsert({
        where: { dayOfWeek: day },
        update: {
          dayLabel: DAY_LABELS[day],
          isWorking: true,
          activeSlots: [...STANDARD_TIME_SLOTS],
        },
        create: {
          dayOfWeek: day,
          dayLabel: DAY_LABELS[day],
          isWorking: true,
          activeSlots: [...STANDARD_TIME_SLOTS],
        },
      });
    }
    schedulesChanged = true;
  }

  async function createLinkedClient(suffix, overrides = {}) {
    const phone = makeUniquePhone();
    const client = await prismaA.client.create({
      data: {
        name: `Phase 4C ${suffix}`,
        phone,
        goal: 'Kiểm thử concurrency Phase 4',
        packageTotal: 10,
        packageUsed: 0,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_${suffix}`,
        ...overrides,
      },
    });
    const user = await prismaA.user.create({
      data: {
        phone,
        passwordHash: 'test-only-hash',
        name: client.name,
        role: 'CLIENT',
        clientId: client.id,
      },
    });
    return { client, user };
  }

  function clientJwt(client, user) {
    return {
      userId: user.id,
      phone: user.phone,
      role: 'CLIENT',
      clientId: client.id,
      name: client.name,
    };
  }

  async function createSession(clientId, ymd, time, overrides = {}) {
    const d = dateUtils.toPrismaDate(ymd);
    return prismaA.session.create({
      data: {
        clientId,
        dateLabel: display(ymd),
        sessionDate: d,
        sessionDateCanonical: d,
        time,
        workoutType: 'Phase 4C test',
        ...overrides,
      },
    });
  }

  function countFulfilled(results) {
    return results.filter((item) => item.status === 'fulfilled').length;
  }

  function countRejected(results) {
    return results.filter((item) => item.status === 'rejected').length;
  }

  before(async () => {
    prismaA = createTestPrisma(config);
    prismaB = createTestPrisma(config);
    await assertTestDbReady(prismaA, config);
    await prismaA.client.deleteMany({
      where: { note: { startsWith: NOTE_PREFIX } },
    });
    await ensureAllActiveSchedules();
  });

  after(async () => {
    if (prismaA) {
      await prismaA.client
        .deleteMany({ where: { note: { startsWith: NOTE_PREFIX } } })
        .catch(() => {});
      if (schedulesChanged) {
        for (let day = 0; day <= 6; day += 1) {
          await prismaA.workSchedule
            .upsert({
              where: { dayOfWeek: day },
              update: {
                dayLabel: DAY_LABELS[day],
                isWorking: true,
                activeSlots: [...STANDARD_TIME_SLOTS],
              },
              create: {
                dayOfWeek: day,
                dayLabel: DAY_LABELS[day],
                isWorking: true,
                activeSlots: [...STANDARD_TIME_SLOTS],
              },
            })
            .catch(() => {});
        }
      }
      await prismaA.$disconnect();
    }
    if (prismaB) await prismaB.$disconnect();
  });

  test('E1 — Hai request tạo học viên cùng số điện thoại: chỉ một thành công', async () => {
    const phone = makeUniquePhone();
    const dtoA = {
      name: 'Phase 4C E1 A',
      phone: `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}`,
      goal: 'Giảm mỡ',
      packageTotal: 12,
      note: `${NOTE_PREFIX}_E1A`,
    };
    const dtoB = {
      ...dtoA,
      name: 'Phase 4C E1 B',
      note: `${NOTE_PREFIX}_E1B`,
    };

    const results = await Promise.allSettled([
      new ClientsService(prismaA).create(dtoA),
      new ClientsService(prismaB).create(dtoB),
    ]);

    assert.equal(countFulfilled(results), 1);
    assert.equal(countRejected(results), 1);
    const rejected = results.find((item) => item.status === 'rejected');
    assert.equal(statusOf(rejected.reason), 409);

    const clients = await prismaA.client.findMany({ where: { phone } });
    const users = await prismaA.user.findMany({ where: { phone } });
    assert.equal(clients.length, 1);
    assert.equal(users.length, 1);
    assert.equal(users[0].clientId, clients[0].id);
    assert.equal(clients[0].packageUsed, 0);
  });

  test('E2 — Hai request cập nhật số điện thoại về cùng một giá trị: chỉ một thành công', async () => {
    const a = await createLinkedClient('E2A');
    const b = await createLinkedClient('E2B');
    const targetPhone = makeUniquePhone();

    const results = await Promise.allSettled([
      new ClientsService(prismaA).update(a.client.id, { phone: targetPhone }),
      new ClientsService(prismaB).update(b.client.id, { phone: targetPhone }),
    ]);

    assert.equal(countFulfilled(results), 1);
    assert.equal(countRejected(results), 1);
    const rejected = results.find((item) => item.status === 'rejected');
    assert.equal(statusOf(rejected.reason), 409);

    const targetClients = await prismaA.client.findMany({
      where: { phone: targetPhone },
    });
    const targetUsers = await prismaA.user.findMany({
      where: { phone: targetPhone },
    });
    assert.equal(targetClients.length, 1);
    assert.equal(targetUsers.length, 1);
    assert.equal(targetUsers[0].clientId, targetClients[0].id);

    const winnerId = targetClients[0].id;
    const loser = winnerId === a.client.id ? b : a;
    const loserClient = await prismaA.client.findUnique({
      where: { id: loser.client.id },
    });
    const loserUser = await prismaA.user.findUnique({
      where: { clientId: loser.client.id },
    });
    assert.equal(loserClient.phone, loser.client.phone);
    assert.equal(loserUser.phone, loser.client.phone);
  });

  test('E3 — Hai request gia hạn cùng học viên: cộng đủ cả hai số buổi', async () => {
    const linked = await createLinkedClient('E3', {
      packageTotal: 10,
      packageUsed: 3,
      status: 'Đang tập',
    });

    const results = await Promise.allSettled([
      new ClientsService(prismaA).renew(linked.client.id, {
        additionalSessions: 5,
      }),
      new ClientsService(prismaB).renew(linked.client.id, {
        additionalSessions: 7,
      }),
    ]);

    assert.equal(countFulfilled(results), 2);
    const dbClient = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.packageTotal, 22);
    assert.equal(dbClient.packageUsed, 3);
    assert.equal(dbClient.status, 'Đang tập');
  });

  test('E4 — Gia hạn đồng thời với hoàn thành buổi tập: bảo toàn cả hai thay đổi', async () => {
    const linked = await createLinkedClient('E4', {
      packageTotal: 10,
      packageUsed: 9,
      status: 'Đang tập',
    });
    const session = await createSession(
      linked.client.id,
      '2098-05-10',
      STANDARD_TIME_SLOTS[0]
    );

    const results = await Promise.allSettled([
      new ClientsService(prismaA).renew(linked.client.id, {
        additionalSessions: 5,
      }),
      new SessionsService(prismaB).complete(session.id, NOW),
    ]);

    assert.equal(results[0].status, 'fulfilled');
    assert.equal(results[1].status, 'fulfilled');

    const dbClient = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(dbClient.packageTotal, 15);
    assert.equal(dbClient.packageUsed, 10);
    assert.equal(dbClient.status, 'Đang tập');
    assert.equal(dbSession.status, 'Đã hoàn thành');
    const logs = await prismaA.interactionLog.count({
      where: {
        clientId: linked.client.id,
        kind: 'SESSION_EVENT',
        eventType: 'SESSION_COMPLETED',
      },
    });
    assert.equal(logs, 1);
  });

  test('E5 — Lưu trữ đồng thời với tạo buổi tập: không còn buổi Sắp tới sau lưu trữ', async () => {
    const linked = await createLinkedClient('E5');

    const results = await Promise.allSettled([
      new ClientsService(prismaA).remove(linked.client.id, ARCHIVE_NOW),
      new SessionsService(prismaB).create(
        {
          clientId: linked.client.id,
          dateLabel: '10/01/2100',
          time: STANDARD_TIME_SLOTS[0],
          workoutType: 'E5 session',
        },
        NOW
      ),
    ]);

    assert.equal(results[0].status, 'fulfilled');
    const dbClient = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.isArchived, true);

    const activeSessions = await prismaA.session.findMany({
      where: { clientId: linked.client.id, status: 'Sắp tới' },
    });
    assert.equal(activeSessions.length, 0);
    const allSessions = await prismaA.session.findMany({
      where: { clientId: linked.client.id },
    });
    if (results[1].status === 'fulfilled') {
      assert.equal(allSessions.length, 1);
      assert.equal(allSessions[0].status, 'Đã hủy');
    } else {
      assert.equal(allSessions.length, 0);
    }
  });

  test('E6 — Lưu trữ đồng thời với gửi yêu cầu đổi lịch: không còn PENDING', async () => {
    const linked = await createLinkedClient('E6');
    const session = await createSession(
      linked.client.id,
      '2100-01-11',
      STANDARD_TIME_SLOTS[0]
    );

    const results = await Promise.allSettled([
      new ClientsService(prismaA).remove(linked.client.id, ARCHIVE_NOW),
      new RescheduleRequestsService(prismaB).create(
        clientJwt(linked.client, linked.user),
        {
          sessionId: session.id,
          requestedDateLabel: '12/01/2100',
          requestedTime: STANDARD_TIME_SLOTS[1],
        },
        NOW
      ),
    ]);

    assert.equal(results[0].status, 'fulfilled');
    const dbClient = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.isArchived, true);
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(dbSession.status, 'Đã hủy');

    const pending = await prismaA.rescheduleRequest.count({
      where: { clientId: linked.client.id, status: 'PENDING' },
    });
    assert.equal(pending, 0);
    const requests = await prismaA.rescheduleRequest.findMany({
      where: { clientId: linked.client.id },
    });
    if (results[1].status === 'fulfilled') {
      assert.equal(requests.length, 1);
      assert.equal(requests[0].status, 'INVALIDATED');
      assert.ok(requests[0].invalidatedAt);
    } else {
      assert.equal(requests.length, 0);
    }
  });

  test('E7 — Lưu trữ đồng thời với phê duyệt đổi lịch: trạng thái cuối nhất quán', async () => {
    const linked = await createLinkedClient('E7');
    const session = await createSession(
      linked.client.id,
      '2100-01-13',
      STANDARD_TIME_SLOTS[0]
    );
    const request = await new RescheduleRequestsService(prismaA).create(
      clientJwt(linked.client, linked.user),
      {
        sessionId: session.id,
        requestedDateLabel: '14/01/2100',
        requestedTime: STANDARD_TIME_SLOTS[1],
      },
      NOW
    );

    const results = await Promise.allSettled([
      new ClientsService(prismaA).remove(linked.client.id, ARCHIVE_NOW),
      new RescheduleRequestsService(prismaB).approve(request.id, {}, NOW),
    ]);

    assert.equal(results[0].status, 'fulfilled');
    const dbClient = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    const dbRequest = await prismaA.rescheduleRequest.findUnique({
      where: { id: request.id },
    });
    const approveLogs = await prismaA.interactionLog.count({
      where: {
        clientId: linked.client.id,
        kind: 'SESSION_EVENT',
        eventType: 'RESCHEDULE_APPROVED',
      },
    });

    assert.equal(dbClient.isArchived, true);
    assert.equal(dbSession.status, 'Đã hủy');
    assert.equal(approveLogs <= 1, true);

    if (dbRequest.status === 'APPROVED') {
      assert.equal(results[1].status, 'fulfilled');
      assert.equal(
        dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
        '2100-01-14'
      );
      assert.equal(dbSession.time, STANDARD_TIME_SLOTS[1]);
      assert.equal(approveLogs, 1);
    } else {
      assert.equal(dbRequest.status, 'INVALIDATED');
      assert.ok(dbRequest.invalidatedAt);
      assert.equal(
        dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
        '2100-01-13'
      );
      assert.equal(dbSession.time, STANDARD_TIME_SLOTS[0]);
      assert.equal(approveLogs, 0);
    }
  });

  test('E8 — Lưu trữ đồng thời với gia hạn gói: không mất số buổi đã cộng', async () => {
    const linked = await createLinkedClient('E8', {
      packageTotal: 10,
      packageUsed: 3,
      status: 'Đang tập',
    });

    const results = await Promise.allSettled([
      new ClientsService(prismaA).remove(linked.client.id, ARCHIVE_NOW),
      new ClientsService(prismaB).renew(linked.client.id, {
        additionalSessions: 5,
      }),
    ]);

    assert.equal(results[0].status, 'fulfilled');
    const renewFulfilled = results[1].status === 'fulfilled';
    const dbClient = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.isArchived, true);
    assert.equal(dbClient.packageUsed, 3);
    assert.equal(dbClient.packageTotal, renewFulfilled ? 15 : 10);
    if (!renewFulfilled) {
      assert.equal(statusOf(results[1].reason), 400);
    }
  });

  test('E9 — Lưu trữ đồng thời với hoàn thành buổi tập: kết quả cuối nhất quán', async () => {
    const linked = await createLinkedClient('E9', {
      packageTotal: 2,
      packageUsed: 0,
      status: 'Đang tập',
    });
    const session = await createSession(
      linked.client.id,
      '2098-05-11',
      STANDARD_TIME_SLOTS[0]
    );

    const results = await Promise.allSettled([
      new ClientsService(prismaA).remove(linked.client.id, ARCHIVE_NOW),
      new SessionsService(prismaB).complete(session.id, NOW),
    ]);

    assert.equal(results[1].status, 'fulfilled');
    const archiveFulfilled = results[0].status === 'fulfilled';
    if (!archiveFulfilled) {
      assert.equal(statusOf(results[0].reason), 409);
    }

    const dbClient = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(dbClient.isArchived, archiveFulfilled);
    assert.equal(dbClient.packageUsed, 1);
    assert.equal(dbSession.status, 'Đã hoàn thành');
  });
}
