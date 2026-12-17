// ============================================================
// Phase 5 — PostgreSQL concurrency tests (UC-07, UC-09, UC-10, lưu trữ)
// 2 kết nối độc lập; kiểm tra trạng thái cuối trực tiếp trong DB thật.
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
    'Phase 5 PostgreSQL concurrency tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const { ClientPortalService } = loadBackend(
    'client-portal/client-portal.service.js'
  );
  const { ClientsService } = loadBackend('clients/clients.service.js');
  const { InbodyService } = loadBackend('inbody/inbody.service.js');
  const { InteractionsService } = loadBackend(
    'interactions/interactions.service.js'
  );

  const NOW = new Date('2099-06-15T03:00:00.000Z');
  const CONFIRM_NOW = new Date('2099-06-15T04:00:00.000Z');
  const NOTE_PREFIX = 'PHASE5C_TEST';

  let prismaA;
  let prismaB;

  async function createLinkedClient(suffix, overrides = {}) {
    const phone = makeUniquePhone();
    const client = await prismaA.client.create({
      data: {
        name: `Phase 5C ${suffix}`,
        phone,
        goal: 'Kiểm thử concurrency Phase 5',
        packageTotal: 10,
        packageUsed: 2,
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

  function jwtFor(client, user) {
    return {
      userId: user.id,
      phone: user.phone,
      role: 'CLIENT',
      clientId: client.id,
      name: client.name,
    };
  }

  function countFulfilled(results) {
    return results.filter((item) => item.status === 'fulfilled').length;
  }

  before(async () => {
    prismaA = createTestPrisma(config);
    prismaB = createTestPrisma(config);
    await assertTestDbReady(prismaA, config);
    await prismaA.client.deleteMany({
      where: { note: { startsWith: NOTE_PREFIX } },
    });
  });

  after(async () => {
    if (prismaA) {
      await prismaA.client
        .deleteMany({ where: { note: { startsWith: NOTE_PREFIX } } })
        .catch(() => {});
      await prismaA.$disconnect();
    }
    if (prismaB) await prismaB.$disconnect();
  });

  test('F1 — Hai yêu cầu liên hệ đồng thời cùng học viên: không mất revision/log', async () => {
    const linked = await createLinkedClient('F1');
    const jwt = jwtFor(linked.client, linked.user);

    const results = await Promise.allSettled([
      new ClientPortalService(prismaA).sendZaloMessage(
        jwt,
        { messageText: 'Tin đồng thời A' },
        NOW
      ),
      new ClientPortalService(prismaB).sendZaloMessage(
        jwt,
        { messageText: 'Tin đồng thời B' },
        NOW
      ),
    ]);

    assert.equal(countFulfilled(results), 2);
    const db = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.zaloRevision, 2);
    assert.equal(db.hasUnreadZalo, true);
    assert.ok(['Tin đồng thời A', 'Tin đồng thời B'].includes(db.lastZaloMessage));

    const logs = await prismaA.interactionLog.findMany({
      where: {
        clientId: linked.client.id,
        kind: 'CLIENT_CONTACT',
        eventType: 'CONTACT_SENT',
      },
    });
    assert.equal(logs.length, 2);
    const contents = logs.map((log) => log.content).sort();
    assert.deepEqual(contents, [
      '[Zalo OA - Học viên nhắn]: Tin đồng thời A',
      '[Zalo OA - Học viên nhắn]: Tin đồng thời B',
    ]);
  });

  test('F2 — Gửi yêu cầu mới đồng thời xác nhận yêu cầu cũ: yêu cầu mới không bị xóa', async () => {
    const linked = await createLinkedClient('F2', {
      hasUnreadZalo: true,
      lastZaloMessage: 'Tin cũ',
      lastZaloTime: '2026-01-01T00:00:00.000Z',
      zaloRevision: 1,
    });
    const jwt = jwtFor(linked.client, linked.user);

    const results = await Promise.allSettled([
      new ClientPortalService(prismaA).sendZaloMessage(
        jwt,
        { messageText: 'Tin mới đồng thời' },
        NOW
      ),
      new ClientsService(prismaB).markZaloContacted(
        linked.client.id,
        { zaloRevision: 1 },
        CONFIRM_NOW
      ),
    ]);

    assert.equal(results[0].status, 'fulfilled');
    const confirmFulfilled = results[1].status === 'fulfilled';
    if (!confirmFulfilled) {
      assert.equal(statusOf(results[1].reason), 409);
    }

    const db = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.hasUnreadZalo, true, 'yêu cầu mới phải giữ trạng thái chờ');
    assert.equal(db.zaloRevision, 2);
    assert.equal(db.lastZaloMessage, 'Tin mới đồng thời');
    assert.equal(db.lastZaloTime, NOW.toISOString());

    const skippedLogs = await prismaA.interactionLog.count({
      where: {
        clientId: linked.client.id,
        eventType: 'CONTACT_SENT',
      },
    });
    const confirmLogs = await prismaA.interactionLog.count({
      where: {
        clientId: linked.client.id,
        eventType: 'CONTACT_CONFIRMED',
      },
    });
    assert.equal(skippedLogs, 1);
    assert.equal(confirmLogs, confirmFulfilled ? 1 : 0);
  });

  test('F3 — Hai PT xác nhận đồng thời cùng revision: idempotent, chỉ 1 log xác nhận', async () => {
    const linked = await createLinkedClient('F3');
    const jwt = jwtFor(linked.client, linked.user);
    await new ClientPortalService(prismaA).sendZaloMessage(
      jwt,
      { messageText: 'Chờ xác nhận' },
      NOW
    );
    const beforeConfirm = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(beforeConfirm.zaloRevision, 1);

    const results = await Promise.allSettled([
      new ClientsService(prismaA).markZaloContacted(
        linked.client.id,
        { zaloRevision: 1 },
        CONFIRM_NOW
      ),
      new ClientsService(prismaB).markZaloContacted(
        linked.client.id,
        { zaloRevision: 1 },
        CONFIRM_NOW
      ),
    ]);

    assert.equal(countFulfilled(results), 2);
    const values = results.map((item) => item.value);
    assert.equal(
      values.filter((item) => item.alreadyConfirmed === true).length,
      1
    );
    assert.equal(
      values.filter((item) => item.alreadyConfirmed === false).length,
      1
    );

    const db = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.hasUnreadZalo, false);
    assert.equal(db.zaloRevision, 1);
    assert.equal(db.lastZaloMessage, 'Chờ xác nhận');
    assert.equal(db.lastZaloTime, beforeConfirm.lastZaloTime);
    assert.equal(
      await prismaA.interactionLog.count({
        where: {
          clientId: linked.client.id,
          eventType: 'CONTACT_CONFIRMED',
        },
      }),
      1
    );
  });

  test('F4 — Lưu trữ đồng thời với gửi yêu cầu liên hệ: không ghi dữ liệu sau khi lưu trữ thắng', async () => {
    const linked = await createLinkedClient('F4');
    const jwt = jwtFor(linked.client, linked.user);

    const results = await Promise.allSettled([
      new ClientsService(prismaA).remove(linked.client.id, NOW),
      new ClientPortalService(prismaB).sendZaloMessage(
        jwt,
        { messageText: 'Tin đồng thời với lưu trữ' },
        NOW
      ),
    ]);

    assert.equal(results[0].status, 'fulfilled');
    const sendFulfilled = results[1].status === 'fulfilled';
    if (!sendFulfilled) {
      assert.equal(statusOf(results[1].reason), 403);
    }

    const db = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.isArchived, true);
    assert.equal(db.zaloRevision, sendFulfilled ? 1 : 0);
    assert.equal(db.hasUnreadZalo, sendFulfilled);
    const logs = await prismaA.interactionLog.count({
      where: {
        clientId: linked.client.id,
        eventType: 'CONTACT_SENT',
      },
    });
    assert.equal(logs, sendFulfilled ? 1 : 0);
  });

  test('F5 — Lưu trữ đồng thời với xác nhận liên hệ: trạng thái cuối nhất quán', async () => {
    const linked = await createLinkedClient('F5');
    const jwt = jwtFor(linked.client, linked.user);
    await new ClientPortalService(prismaA).sendZaloMessage(
      jwt,
      { messageText: 'Tin cần xác nhận' },
      NOW
    );
    const before = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });

    const results = await Promise.allSettled([
      new ClientsService(prismaA).remove(linked.client.id, NOW),
      new ClientsService(prismaB).markZaloContacted(
        linked.client.id,
        { zaloRevision: before.zaloRevision },
        CONFIRM_NOW
      ),
    ]);

    assert.equal(results[0].status, 'fulfilled');
    const confirmFulfilled = results[1].status === 'fulfilled';
    if (!confirmFulfilled) {
      assert.equal(statusOf(results[1].reason), 400);
    }

    const db = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.isArchived, true);
    assert.equal(db.zaloRevision, before.zaloRevision);
    assert.equal(db.lastZaloMessage, 'Tin cần xác nhận');
    assert.equal(db.lastZaloTime, before.lastZaloTime);
    assert.equal(db.hasUnreadZalo, confirmFulfilled ? false : true);
    const confirmLogs = await prismaA.interactionLog.count({
      where: {
        clientId: linked.client.id,
        eventType: 'CONTACT_CONFIRMED',
      },
    });
    assert.equal(confirmLogs, confirmFulfilled ? 1 : 0);
  });

  test('F6 — Lưu trữ đồng thời với thêm InBody: không ghi vào hồ sơ đã lưu trữ', async () => {
    const linked = await createLinkedClient('F6');
    const results = await Promise.allSettled([
      new ClientsService(prismaA).remove(linked.client.id, NOW),
      new InbodyService(prismaB).create(
        {
          clientId: linked.client.id,
          measuredAt: NOW.toISOString(),
          weight: 70,
          bodyFat: 20,
          muscleMass: 30,
          bmi: 22,
        },
        NOW
      ),
    ]);

    assert.equal(results[0].status, 'fulfilled');
    const inbodyFulfilled = results[1].status === 'fulfilled';
    if (!inbodyFulfilled) {
      assert.equal(statusOf(results[1].reason), 400);
    }
    const db = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.isArchived, true);
    const records = await prismaA.inBodyRecord.count({
      where: { clientId: linked.client.id },
    });
    assert.equal(records, inbodyFulfilled ? 1 : 0);
  });

  test('F7 — Lưu trữ đồng thời với thêm ghi chú nội bộ: không ghi vào hồ sơ đã lưu trữ', async () => {
    const linked = await createLinkedClient('F7');
    const results = await Promise.allSettled([
      new ClientsService(prismaA).remove(linked.client.id, NOW),
      new InteractionsService(prismaB).create(
        { clientId: linked.client.id, content: 'Ghi chú đồng thời' },
        NOW
      ),
    ]);

    assert.equal(results[0].status, 'fulfilled');
    const noteFulfilled = results[1].status === 'fulfilled';
    if (!noteFulfilled) {
      assert.equal(statusOf(results[1].reason), 400);
    }
    const db = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.isArchived, true);
    const logs = await prismaA.interactionLog.count({
      where: {
        clientId: linked.client.id,
        kind: 'INTERNAL_NOTE',
        eventType: 'NOTE_CREATED',
      },
    });
    assert.equal(logs, noteFulfilled ? 1 : 0);
  });
}
