// ============================================================
// Phase 4 — Business integration tests trên PostgreSQL TEST thật
// UC-01/UC-02: tạo/cập nhật học viên, phone D14, mật khẩu khởi tạo,
// gia hạn gói, lưu trữ mềm D04/D15, đồng bộ Client Portal.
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
const { getBackendLibs } = require('../helpers/http-test-app.cjs');

const config = loadTestConfig();

if (!config) {
  test(
    'Phase 4 PostgreSQL business tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const { ClientsService } = loadBackend('clients/clients.service.js');
  const { ClientPortalService } = loadBackend(
    'client-portal/client-portal.service.js'
  );
  const { RescheduleRequestsService } = loadBackend(
    'reschedule-requests/reschedule-requests.service.js'
  );
  const { SessionsService } = loadBackend('sessions/sessions.service.js');
  const dateUtils = loadBackend('sessions/date-utils.js');
  const { STANDARD_TIME_SLOTS } = loadBackend('sessions/sessions.constants.js');
  const { hash, compare } = getBackendLibs();

  const NOW = new Date('2099-06-15T03:00:00.000Z'); // 10:00 15/06/2099 giờ VN
  const NOW_ARCHIVE = new Date('2099-06-15T07:30:00.000Z'); // 14:30 15/06/2099 giờ VN
  const NOTE_PREFIX = 'PHASE4_TEST';
  const BLOCK_PREFIX = 'PHASE4_TEST_BLOCK';
  const PT_USER = {
    userId: 999999,
    phone: '0900000000',
    role: 'PT',
    clientId: null,
    name: 'PT Test',
  };

  let prisma;
  const extraUserPhones = [];

  function display(ymd) {
    return dateUtils.ymdToDisplayDate(ymd);
  }

  function formatPhoneForInput(phone) {
    return `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}`;
  }

  function plus84Phone(phone) {
    return `+84 ${phone.slice(1, 4)} ${phone.slice(4)}`;
  }

  async function createDirectClient(suffix, overrides = {}) {
    const phone = overrides.phone || makeUniquePhone();
    return prisma.client.create({
      data: {
        name: `Phase 4 ${suffix}`,
        phone,
        goal: 'Kiểm thử Phase 4',
        packageTotal: 12,
        packageUsed: 0,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_${suffix}`,
        ...overrides,
      },
    });
  }

  async function createDirectUser(client, suffix, overrides = {}) {
    const phone = overrides.phone || client.phone;
    extraUserPhones.push(phone);
    return prisma.user.create({
      data: {
        phone,
        passwordHash: 'test-only-hash',
        name: client ? client.name : `User ${suffix}`,
        role: 'CLIENT',
        clientId: client ? client.id : null,
        ...overrides,
      },
    });
  }

  async function createLinkedClient(suffix, clientOverrides = {}) {
    const client = await createDirectClient(suffix, clientOverrides);
    const user = await createDirectUser(client, suffix);
    return { client, user };
  }

  async function createPtUser(suffix) {
    const phone = makeUniquePhone();
    extraUserPhones.push(phone);
    return prisma.user.create({
      data: {
        phone,
        passwordHash: await hash('123456', 4),
        name: `Phase 4 PT ${suffix}`,
        role: 'PT',
        clientId: null,
      },
    });
  }

  async function createSession(clientId, ymd, time, overrides = {}) {
    const d = dateUtils.toPrismaDate(ymd);
    return prisma.session.create({
      data: {
        clientId,
        dateLabel: display(ymd),
        sessionDate: d,
        sessionDateCanonical: d,
        time,
        workoutType: 'Phase 4 test',
        ...overrides,
      },
    });
  }

  async function createPendingRequest(clientId, session, targetYmd, targetTime) {
    const originalYmd = dateUtils.fromPrismaDate(session.sessionDateCanonical);
    return prisma.rescheduleRequest.create({
      data: {
        sessionId: session.id,
        clientId,
        requestedDateLabel: display(targetYmd),
        requestedDate: dateUtils.toPrismaDate(targetYmd),
        requestedTime: targetTime,
        originalSessionDate: dateUtils.toPrismaDate(originalYmd),
        originalTime: session.time,
        reason: 'Phase 4 pending',
        status: 'PENDING',
      },
    });
  }

  async function installTrigger({
    table,
    timing = 'BEFORE',
    event,
    conditionColumn,
    conditionValue,
    nameSuffix,
  }) {
    const fnName = `phase4_fail_${nameSuffix}`;
    const triggerName = `phase4_fail_trg_${nameSuffix}`;
    await prisma.$executeRawUnsafe(
      `CREATE OR REPLACE FUNCTION ${fnName}() RETURNS trigger AS $$
       BEGIN
         IF NEW."${conditionColumn}" = ${conditionValue} THEN
           RAISE EXCEPTION 'forced failure for phase4 rollback test';
         END IF;
         RETURN NEW;
       END;
       $$ LANGUAGE plpgsql;`
    );
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER ${triggerName} ${timing} ${event} ON "${table}"
       FOR EACH ROW EXECUTE FUNCTION ${fnName}();`
    );
    return async () => {
      await prisma.$executeRawUnsafe(
        `DROP TRIGGER IF EXISTS ${triggerName} ON "${table}";`
      );
      await prisma.$executeRawUnsafe(
        `DROP FUNCTION IF EXISTS ${fnName}();`
      );
    };
  }

  function cleanupClientWhere() {
    return {
      OR: [
        { note: { startsWith: NOTE_PREFIX } },
        { name: { startsWith: 'Phase 4 ' } },
      ],
    };
  }

  before(async () => {
    prisma = createTestPrisma(config);
    await assertTestDbReady(prisma, config);
    await prisma.client.deleteMany({
      where: cleanupClientWhere(),
    });
    await prisma.blockedSlot.deleteMany({
      where: { reason: { startsWith: BLOCK_PREFIX } },
    });
  });

  after(async () => {
    if (prisma) {
      await prisma.client
        .deleteMany({ where: cleanupClientWhere() })
        .catch(() => {});
      if (extraUserPhones.length > 0) {
        await prisma.user
          .deleteMany({ where: { phone: { in: [...new Set(extraUserPhones)] } } })
          .catch(() => {});
      }
      await prisma.$disconnect();
    }
  });

  // ==========================================================
  // Nhóm B — Tạo và cập nhật học viên
  // ==========================================================
  test('B1 — Tạo Client + User thành công, mật khẩu khởi tạo ngẫu nhiên và chỉ trả một lần', async () => {
    const rawPhone = makeUniquePhone();
    const service = new ClientsService(prisma);

    const created = await service.create({
      name: '  Phase 4 B1  ',
      phone: formatPhoneForInput(rawPhone),
      goal: '  Giảm mỡ  ',
      packageTotal: 12,
      note: `${NOTE_PREFIX}_B1`,
      packageUsed: 99,
      status: 'Hết hạn',
      isArchived: true,
    });

    assert.equal(created.phone, rawPhone);
    assert.equal(created.name, 'Phase 4 B1');
    assert.equal(created.goal, 'Giảm mỡ');
    assert.equal(created.packageTotal, 12);
    assert.equal(created.packageUsed, 0);
    assert.equal(created.status, 'Đang tập');
    assert.equal(created.isArchived, false);
    assert.equal(typeof created.initialPassword, 'string');
    assert.ok(created.initialPassword.length >= 8);
    assert.notEqual(created.initialPassword, '123456');
    assert.equal('passwordHash' in created, false);

    const dbClient = await prisma.client.findUnique({
      where: { id: created.id },
    });
    assert.equal(dbClient.phone, rawPhone);
    assert.equal(dbClient.packageUsed, 0);
    assert.equal(dbClient.status, 'Đang tập');
    assert.equal(dbClient.isArchived, false);

    const dbUser = await prisma.user.findUnique({
      where: { clientId: created.id },
    });
    assert.ok(dbUser);
    assert.equal(dbUser.role, 'CLIENT');
    assert.equal(dbUser.phone, rawPhone);
    assert.equal(dbUser.clientId, created.id);
    assert.notEqual(dbUser.passwordHash, created.initialPassword);
    assert.equal(await compare(created.initialPassword, dbUser.passwordHash), true);

    // Tạo học viên khác: mật khẩu/hash không được giống nhau
    const rawPhone2 = makeUniquePhone();
    const created2 = await service.create({
      name: 'Phase 4 B1 second',
      phone: rawPhone2,
      goal: 'Tăng cơ',
      packageTotal: 24,
      note: `${NOTE_PREFIX}_B1B`,
    });
    assert.notEqual(created.initialPassword, created2.initialPassword);
    const dbUser2 = await prisma.user.findUnique({
      where: { clientId: created2.id },
    });
    assert.notEqual(dbUser.passwordHash, dbUser2.passwordHash);
    assert.equal(
      await compare(created.initialPassword, dbUser2.passwordHash),
      false
    );

    // API đọc hồ sơ không trả lại mật khẩu khởi tạo / passwordHash
    const list = await service.findAll();
    const listItem = list.find((item) => item.id === created.id);
    assert.ok(!('initialPassword' in listItem));
    assert.ok(!('passwordHash' in listItem));
    const detail = await service.findOne(created.id);
    assert.ok(!('initialPassword' in detail));
    assert.ok(!('passwordHash' in detail));
    assert.ok(!JSON.stringify(detail).includes('passwordHash'));
  });

  test('B2 — Từ chối trùng số điện thoại sau chuẩn hóa trên Client/User, kể cả PT và đã lưu trữ', async () => {
    const service = new ClientsService(prisma);

    // Trùng Client đang hoạt động (gửi +84 có phân cách)
    const active = await createLinkedClient('B2Active');
    await assert.rejects(
      () =>
        service.create({
          name: 'B2 Duplicate active',
          phone: plus84Phone(active.client.phone),
          goal: 'Tăng cơ',
          packageTotal: 12,
          note: `${NOTE_PREFIX}_B2_DUP_ACTIVE`,
        }),
      (error) => statusOf(error) === 409
    );
    assert.equal(
      await prisma.client.count({
        where: { note: `${NOTE_PREFIX}_B2_DUP_ACTIVE` },
      }),
      0
    );

    // Trùng Client đã lưu trữ
    const archivedPhone = makeUniquePhone();
    await createDirectClient('B2Archived', {
      phone: archivedPhone,
      isArchived: true,
    });
    await assert.rejects(
      () =>
        service.create({
          name: 'B2 Duplicate archived',
          phone: formatPhoneForInput(archivedPhone),
          goal: 'Tăng cơ',
          packageTotal: 12,
          note: `${NOTE_PREFIX}_B2_DUP_ARCHIVED`,
        }),
      (error) => statusOf(error) === 409
    );

    // Trùng tài khoản PT
    const pt = await createPtUser('B2');
    await assert.rejects(
      () =>
        service.create({
          name: 'B2 Duplicate PT',
          phone: pt.phone,
          goal: 'Tăng cơ',
          packageTotal: 12,
          note: `${NOTE_PREFIX}_B2_DUP_PT`,
        }),
      (error) => statusOf(error) === 409
    );

    // Trùng User tồn tại nhưng chưa có Client
    const orphanPhone = makeUniquePhone();
    extraUserPhones.push(orphanPhone);
    await prisma.user.create({
      data: {
        phone: orphanPhone,
        passwordHash: 'test-only-hash',
        name: 'Orphan User',
        role: 'CLIENT',
        clientId: null,
      },
    });
    await assert.rejects(
      () =>
        service.create({
          name: 'B2 Duplicate orphan user',
          phone: orphanPhone,
          goal: 'Tăng cơ',
          packageTotal: 12,
          note: `${NOTE_PREFIX}_B2_DUP_ORPHAN`,
        }),
      (error) => statusOf(error) === 409
    );
  });

  test('B3 — Từ chối dữ liệu tạo học viên không hợp lệ', async () => {
    const service = new ClientsService(prisma);
    const phone = makeUniquePhone();

    for (const packageTotal of [0, -1, 1.5, 'abc']) {
      await assert.rejects(
        () =>
          service.create({
            name: 'B3 Invalid',
            phone,
            goal: 'Giảm mỡ',
            packageTotal,
            note: `${NOTE_PREFIX}_B3_${String(packageTotal)}`,
          }),
        (error) => statusOf(error) === 400
      );
    }

    for (const invalidPhone of ['0901abc', '84901234567', '090123456', '']) {
      await assert.rejects(
        () =>
          service.create({
            name: 'B3 Invalid phone',
            phone: invalidPhone,
            goal: 'Giảm mỡ',
            packageTotal: 12,
            note: `${NOTE_PREFIX}_B3_PHONE`,
          }),
        (error) => statusOf(error) === 400
      );
    }

    await assert.rejects(
      () =>
        service.create({
          name: '   ',
          phone,
          goal: 'Giảm mỡ',
          packageTotal: 12,
          note: `${NOTE_PREFIX}_B3_NAME`,
        }),
      (error) => statusOf(error) === 400
    );
    await assert.rejects(
      () =>
        service.create({
          name: 'B3 Goal',
          phone,
          goal: '   ',
          packageTotal: 12,
          note: `${NOTE_PREFIX}_B3_GOAL`,
        }),
      (error) => statusOf(error) === 400
    );

    assert.equal(
      await prisma.client.count({
        where: { note: { startsWith: `${NOTE_PREFIX}_B3` } },
      }),
      0
    );
  });

  test('B4 — Rollback toàn bộ khi tạo User thất bại (không để Client mồ côi)', async () => {
    const service = new ClientsService(prisma);
    const phone = makeUniquePhone();
    const dropTrigger = await installTrigger({
      table: 'User',
      event: 'INSERT',
      conditionColumn: 'phone',
      conditionValue: `'${phone}'`,
      nameSuffix: 'create_user',
    });
    try {
      await assert.rejects(
        () =>
          service.create({
            name: 'B4 Rollback',
            phone,
            goal: 'Giảm mỡ',
            packageTotal: 12,
            note: `${NOTE_PREFIX}_B4`,
          }),
        () => true
      );
    } finally {
      await dropTrigger();
    }

    assert.equal(
      await prisma.client.count({ where: { phone } }),
      0,
      'Client phải được rollback'
    );
    assert.equal(
      await prisma.user.count({ where: { phone } }),
      0,
      'User không được tồn tại'
    );
  });

  test('B5 — Cập nhật họ tên/số điện thoại đồng bộ Client và User trong cùng transaction', async () => {
    const service = new ClientsService(prisma);
    const phone = makeUniquePhone();
    const created = await service.create({
      name: 'Phase 4 B5',
      phone,
      goal: 'Giảm mỡ',
      packageTotal: 12,
      note: `${NOTE_PREFIX}_B5`,
    });
    const newPhone = makeUniquePhone();

    const updated = await service.update(created.id, {
      name: '  Phase 4 B5 Updated  ',
      phone: formatPhoneForInput(newPhone),
      goal: '  Tăng cơ  ',
      status: 'Tạm nghỉ',
      note: '  ghi chú mới  ',
    });

    assert.equal(updated.name, 'Phase 4 B5 Updated');
    assert.equal(updated.phone, newPhone);
    assert.equal(updated.goal, 'Tăng cơ');
    assert.equal(updated.status, 'Tạm nghỉ');
    assert.equal(updated.note, 'ghi chú mới');

    const dbClient = await prisma.client.findUnique({
      where: { id: created.id },
    });
    const dbUser = await prisma.user.findUnique({
      where: { clientId: created.id },
    });
    assert.equal(dbClient.phone, newPhone);
    assert.equal(dbClient.name, 'Phase 4 B5 Updated');
    assert.equal(dbUser.phone, newPhone);
    assert.equal(dbUser.name, 'Phase 4 B5 Updated');
    assert.equal(
      await prisma.user.count({ where: { phone } }),
      0
    );
  });

  test('B6 — Từ chối cập nhật số điện thoại trùng Client/User/PT/hồ sơ đã lưu trữ', async () => {
    const service = new ClientsService(prisma);
    const a = await createLinkedClient('B6A');
    const b = await createLinkedClient('B6B');
    const pt = await createPtUser('B6');
    const archivedPhone = makeUniquePhone();
    await createDirectClient('B6Archived', {
      phone: archivedPhone,
      isArchived: true,
    });

    for (const targetPhone of [b.client.phone, pt.phone, archivedPhone]) {
      await assert.rejects(
        () => service.update(a.client.id, { phone: targetPhone }),
        (error) => statusOf(error) === 409
      );
    }

    const dbA = await prisma.client.findUnique({
      where: { id: a.client.id },
    });
    const userA = await prisma.user.findUnique({
      where: { clientId: a.client.id },
    });
    assert.equal(dbA.phone, a.client.phone);
    assert.equal(userA.phone, a.client.phone);
  });

  test('B7 — Chặn mass assignment/cập nhật trực tiếp các trường hệ thống và gói tập', async () => {
    const service = new ClientsService(prisma);
    const created = await service.create({
      name: 'Phase 4 B7',
      phone: makeUniquePhone(),
      goal: 'Giảm mỡ',
      packageTotal: 12,
      note: `${NOTE_PREFIX}_B7`,
    });
    const before = await prisma.client.findUnique({
      where: { id: created.id },
    });

    const forbiddenPayloads = [
      { packageUsed: 5 },
      { packageTotal: 99 },
      { isArchived: true },
      { role: 'PT' },
      { passwordHash: 'hacked' },
      { clientId: 999 },
      { lastWorkoutDate: new Date() },
      { lastInteractionAt: new Date() },
      { zaloRevision: 999 },
      { hasUnreadZalo: true },
      { packageUsed: 0, name: 'Should fail' },
    ];
    for (const payload of forbiddenPayloads) {
      await assert.rejects(
        () => service.update(created.id, payload),
        (error) => statusOf(error) === 400,
        `phải chặn payload: ${JSON.stringify(payload)}`
      );
    }

    const after = await prisma.client.findUnique({
      where: { id: created.id },
    });
    const user = await prisma.user.findUnique({
      where: { clientId: created.id },
    });
    assert.equal(after.packageUsed, before.packageUsed);
    assert.equal(after.packageTotal, before.packageTotal);
    assert.equal(after.isArchived, false);
    assert.equal(after.name, before.name);
    assert.equal(after.zaloRevision, before.zaloRevision);
    assert.equal(user.role, 'CLIENT');
    assert.equal(user.clientId, created.id);
    assert.notEqual(user.passwordHash, 'hacked');
  });

  test('B8 — Không cho chuyển trạng thái sang Đang tập khi gói đã hết buổi; vẫn cho Đang tập/Tạm nghỉ hợp lệ', async () => {
    const service = new ClientsService(prisma);
    const full = await createLinkedClient('B8Full', {
      packageTotal: 2,
      packageUsed: 2,
      status: 'Hết hạn',
    });
    await assert.rejects(
      () => service.update(full.client.id, { status: 'Đang tập' }),
      (error) => statusOf(error) === 400
    );
    const dbFull = await prisma.client.findUnique({
      where: { id: full.client.id },
    });
    assert.equal(dbFull.status, 'Hết hạn');

    // Hết hạn nhưng thực tế còn buổi -> cho phép chuyển Đang tập
    const hasRemaining = await createLinkedClient('B8Remaining', {
      packageTotal: 5,
      packageUsed: 3,
      status: 'Hết hạn',
    });
    const reopened = await service.update(hasRemaining.client.id, {
      status: 'Đang tập',
    });
    assert.equal(reopened.status, 'Đang tập');

    // Luồng Đang tập -> Tạm nghỉ hợp lệ
    const normal = await createLinkedClient('B8Normal');
    const paused = await service.update(normal.client.id, {
      status: 'Tạm nghỉ',
    });
    assert.equal(paused.status, 'Tạm nghỉ');
  });

  test('B9 — Rollback toàn bộ khi cập nhật tài khoản liên kết thất bại', async () => {
    const service = new ClientsService(prisma);
    const created = await service.create({
      name: 'Phase 4 B9',
      phone: makeUniquePhone(),
      goal: 'Giảm mỡ',
      packageTotal: 12,
      note: `${NOTE_PREFIX}_B9`,
    });
    const newPhone = makeUniquePhone();
    const dropTrigger = await installTrigger({
      table: 'User',
      timing: 'BEFORE',
      event: 'UPDATE',
      conditionColumn: 'clientId',
      conditionValue: String(created.id),
      nameSuffix: 'update_user',
    });

    try {
      await assert.rejects(
        () =>
          service.update(created.id, {
            name: 'B9 Changed',
            phone: newPhone,
          }),
        () => true
      );
    } finally {
      await dropTrigger();
    }

    const dbClient = await prisma.client.findUnique({
      where: { id: created.id },
    });
    const dbUser = await prisma.user.findUnique({
      where: { clientId: created.id },
    });
    assert.equal(dbClient.name, 'Phase 4 B9');
    assert.equal(dbClient.phone, created.phone);
    assert.equal(dbUser.name, 'Phase 4 B9');
    assert.equal(dbUser.phone, created.phone);
  });

  test('B10 — Không tự tạo lại tài khoản liên kết khi hồ sơ cũ thiếu User', async () => {
    const service = new ClientsService(prisma);
    const client = await createDirectClient('B10', {
      phone: makeUniquePhone(),
    });
    const newPhone = makeUniquePhone();
    const updated = await service.update(client.id, {
      name: 'B10 Updated',
      phone: newPhone,
    });
    assert.equal(updated.phone, newPhone);
    assert.equal(await prisma.user.count({ where: { clientId: client.id } }), 0);
  });

  // ==========================================================
  // Nhóm C — Gia hạn gói
  // ==========================================================
  test('C1 — Gia hạn hợp lệ cộng atomic packageTotal, giữ packageUsed/lịch sử/Zalo', async () => {
    const service = new ClientsService(prisma);
    const linked = await createLinkedClient('C1', {
      packageTotal: 10,
      packageUsed: 3,
      status: 'Đang tập',
      hasUnreadZalo: true,
      lastZaloMessage: 'Tin chưa xử lý',
      zaloRevision: 7,
      lastWorkoutDate: dateUtils.toPrismaDate('2099-05-01'),
    });
    const session = await createSession(
      linked.client.id,
      '2099-12-10',
      STANDARD_TIME_SLOTS[0]
    );
    const pending = await createPendingRequest(
      linked.client.id,
      session,
      '2099-12-11',
      STANDARD_TIME_SLOTS[1]
    );

    const updated = await service.renew(linked.client.id, {
      additionalSessions: 5,
    });
    assert.equal(updated.packageTotal, 15);
    assert.equal(updated.packageUsed, 3);
    assert.equal(updated.status, 'Đang tập');

    const db = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.packageTotal, 15);
    assert.equal(db.packageUsed, 3);
    assert.equal(db.status, 'Đang tập');
    assert.equal(db.hasUnreadZalo, true);
    assert.equal(db.lastZaloMessage, 'Tin chưa xử lý');
    assert.equal(db.zaloRevision, 7);
    assert.equal(
      dateUtils.fromPrismaDate(db.lastWorkoutDate),
      '2099-05-01'
    );
    assert.ok(await prisma.session.findUnique({ where: { id: session.id } }));
    assert.ok(
      await prisma.rescheduleRequest.findUnique({ where: { id: pending.id } })
    );
    assert.equal(pending.status, 'PENDING');
  });

  test('C2 — Gia hạn học viên Hết hạn chuyển sang Đang tập', async () => {
    const linked = await createLinkedClient('C2', {
      packageTotal: 2,
      packageUsed: 2,
      status: 'Hết hạn',
    });
    const updated = await new ClientsService(prisma).renew(linked.client.id, {
      additionalSessions: 3,
    });
    assert.equal(updated.packageTotal, 5);
    assert.equal(updated.packageUsed, 2);
    assert.equal(updated.status, 'Đang tập');
  });

  test('C3 — Gia hạn học viên Tạm nghỉ giữ nguyên Tạm nghỉ', async () => {
    const linked = await createLinkedClient('C3', {
      packageTotal: 5,
      packageUsed: 1,
      status: 'Tạm nghỉ',
    });
    const updated = await new ClientsService(prisma).renew(linked.client.id, {
      additionalSessions: 2,
    });
    assert.equal(updated.packageTotal, 7);
    assert.equal(updated.status, 'Tạm nghỉ');
  });

  test('C4 — Từ chối số buổi gia hạn âm, 0, thập phân, không hợp lệ', async () => {
    const linked = await createLinkedClient('C4');
    const service = new ClientsService(prisma);
    for (const additionalSessions of [0, -1, 1.5, '2', null, undefined]) {
      await assert.rejects(
        () => service.renew(linked.client.id, { additionalSessions }),
        (error) => statusOf(error) === 400
      );
    }
    const db = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.packageTotal, 12);
  });

  test('C5 — Từ chối gia hạn hồ sơ đã lưu trữ hoặc không tồn tại', async () => {
    const service = new ClientsService(prisma);
    const archived = await createDirectClient('C5', { isArchived: true });
    await assert.rejects(
      () => service.renew(archived.id, { additionalSessions: 5 }),
      (error) => statusOf(error) === 400
    );
    assert.equal(
      (await prisma.client.findUnique({ where: { id: archived.id } }))
        .packageTotal,
      12
    );
    await assert.rejects(
      () => service.renew(999999999, { additionalSessions: 5 }),
      (error) => statusOf(error) === 404
    );
  });

  // ==========================================================
  // Nhóm D — Lưu trữ (soft delete)
  // ==========================================================
  test('D1 — Lưu trữ hợp lệ: hủy buổi tương lai, giải phóng khung, đóng PENDING, giữ lịch sử/gói', async () => {
    const linked = await createLinkedClient('D1', {
      packageTotal: 10,
      packageUsed: 4,
      status: 'Đang tập',
      hasUnreadZalo: true,
      zaloRevision: 6,
    });
    const service = new ClientsService(prisma);

    const history = await createSession(
      linked.client.id,
      '2099-05-10',
      STANDARD_TIME_SLOTS[0],
      { status: 'Đã hoàn thành' }
    );
    const future1 = await createSession(
      linked.client.id,
      '2099-12-12',
      STANDARD_TIME_SLOTS[0]
    );
    const future2 = await createSession(
      linked.client.id,
      '2099-12-13',
      STANDARD_TIME_SLOTS[1]
    );
    const pending = await createPendingRequest(
      linked.client.id,
      future1,
      '2099-12-14',
      STANDARD_TIME_SLOTS[2]
    );
    const inbody = await prisma.inBodyRecord.create({
      data: {
        clientId: linked.client.id,
        measuredAt: new Date('2099-05-01T00:00:00.000Z'),
        weight: 70,
        bodyFat: 20,
        muscleMass: 30,
        bmi: 22,
      },
    });
    const log = await prisma.interactionLog.create({
      data: {
        clientId: linked.client.id,
        content: 'Phase 4 history log',
        nextAction: '',
      },
    });

    const result = await service.remove(linked.client.id, NOW_ARCHIVE);
    assert.equal(result.success, true);
    assert.equal(result.cancelledFutureSessions, 2);
    assert.equal(result.invalidatedPendingRequests, 1);

    const dbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.isArchived, true);
    assert.equal(dbClient.packageTotal, 10);
    assert.equal(dbClient.packageUsed, 4);
    assert.equal(dbClient.hasUnreadZalo, true);
    assert.equal(dbClient.zaloRevision, 6);

    // Không xóa dữ liệu lịch sử
    assert.ok(await prisma.session.findUnique({ where: { id: history.id } }));
    assert.ok(await prisma.session.findUnique({ where: { id: future1.id } }));
    assert.ok(await prisma.session.findUnique({ where: { id: future2.id } }));
    assert.equal(
      (await prisma.session.findUnique({ where: { id: history.id } })).status,
      'Đã hoàn thành'
    );
    assert.equal(
      (await prisma.session.findUnique({ where: { id: future1.id } })).status,
      'Đã hủy'
    );
    assert.equal(
      (await prisma.session.findUnique({ where: { id: future2.id } })).status,
      'Đã hủy'
    );
    assert.ok(
      await prisma.inBodyRecord.findUnique({ where: { id: inbody.id } })
    );
    assert.ok(
      await prisma.interactionLog.findUnique({ where: { id: log.id } })
    );
    assert.ok(
      await prisma.user.findUnique({ where: { clientId: linked.client.id } })
    );

    const dbPending = await prisma.rescheduleRequest.findUnique({
      where: { id: pending.id },
    });
    assert.equal(dbPending.status, 'INVALIDATED');
    assert.ok(dbPending.invalidatedAt);
    assert.equal(dbPending.invalidatedReason, 'Học viên đã bị lưu trữ');

    // Khung giờ tương lai được giải phóng
    const slots = await new SessionsService(prisma).getSlotAvailability(
      '12/12/2099',
      'PT',
      NOW_ARCHIVE
    );
    assert.equal(
      slots.find((slot) => slot.time === STANDARD_TIME_SLOTS[0]).isAvailable,
      true
    );

    // Phân biệt danh sách chưa lưu trữ / đã lưu trữ và xem lịch sử
    const activeList = await service.findAll();
    assert.ok(!activeList.some((item) => item.id === linked.client.id));
    const archivedList = await service.findAll({ archived: true });
    assert.ok(archivedList.some((item) => item.id === linked.client.id));
    const archivedDetail = await service.findOne(linked.client.id);
    assert.equal(archivedDetail.isArchived, true);
    assert.ok(archivedDetail.sessions.length >= 3);
  });

  test('D2 — Chặn lưu trữ khi có buổi Sắp tới đang diễn ra, trả về affectedSessions', async () => {
    const linked = await createLinkedClient('D2');
    const ongoing = await createSession(
      linked.client.id,
      '2099-06-15',
      '14:00 - 15:00' // 14:30 giờ VN -> đang diễn ra
    );
    const future = await createSession(
      linked.client.id,
      '2099-12-20',
      STANDARD_TIME_SLOTS[0]
    );
    const pending = await createPendingRequest(
      linked.client.id,
      future,
      '2099-12-21',
      STANDARD_TIME_SLOTS[1]
    );

    let caught;
    try {
      await new ClientsService(prisma).remove(linked.client.id, NOW_ARCHIVE);
    } catch (error) {
      caught = error;
    }
    assert.ok(caught);
    assert.equal(statusOf(caught), 409);
    const response = caught.getResponse();
    assert.ok(Array.isArray(response.affectedSessions));
    assert.ok(response.affectedSessions.some((item) => item.id === ongoing.id));
    assert.match(
      response.affectedSessions.find((item) => item.id === ongoing.id).reason,
      /đang diễn ra/
    );

    const dbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.isArchived, false);
    assert.equal(
      (await prisma.session.findUnique({ where: { id: ongoing.id } })).status,
      'Sắp tới'
    );
    assert.equal(
      (await prisma.session.findUnique({ where: { id: future.id } })).status,
      'Sắp tới'
    );
    assert.equal(
      (await prisma.rescheduleRequest.findUnique({ where: { id: pending.id } }))
        .status,
      'PENDING'
    );
  });

  test('D3 — Chặn lưu trữ khi có buổi Sắp tới quá giờ chưa ghi nhận kết quả', async () => {
    const linked = await createLinkedClient('D3');
    const overdue = await createSession(
      linked.client.id,
      '2099-06-14',
      '09:00 - 10:00' // đã kết thúc trước 14:30 ngày 15/06
    );

    let caught;
    try {
      await new ClientsService(prisma).remove(linked.client.id, NOW_ARCHIVE);
    } catch (error) {
      caught = error;
    }
    assert.ok(caught);
    assert.equal(statusOf(caught), 409);
    const affected = caught.getResponse().affectedSessions;
    assert.ok(affected.some((item) => item.id === overdue.id));
    assert.match(
      affected.find((item) => item.id === overdue.id).reason,
      /quá giờ|chưa ghi nhận/
    );
    const dbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.isArchived, false);
  });

  test('D4 — Không cho lưu trữ lại hồ sơ đã lưu trữ, không cho sửa/gia hạn', async () => {
    const linked = await createDirectClient('D4', { isArchived: true });
    const service = new ClientsService(prisma);
    await assert.rejects(
      () => service.remove(linked.id, NOW_ARCHIVE),
      (error) => statusOf(error) === 400
    );
    await assert.rejects(
      () => service.update(linked.id, { name: 'D4 Updated' }),
      (error) => statusOf(error) === 400
    );
    await assert.rejects(
      () => service.renew(linked.id, { additionalSessions: 2 }),
      (error) => statusOf(error) === 400
    );
    assert.equal(
      (await prisma.client.findUnique({ where: { id: linked.id } })).name,
      linked.name
    );
  });

  test('D5 — Rollback toàn bộ khi thao tác đóng PENDING trong lưu trữ thất bại', async () => {
    const linked = await createLinkedClient('D5');
    const future = await createSession(
      linked.client.id,
      '2099-12-22',
      STANDARD_TIME_SLOTS[0]
    );
    const pending = await createPendingRequest(
      linked.client.id,
      future,
      '2099-12-23',
      STANDARD_TIME_SLOTS[1]
    );
    const dropTrigger = await installTrigger({
      table: 'RescheduleRequest',
      timing: 'BEFORE',
      event: 'UPDATE',
      conditionColumn: 'clientId',
      conditionValue: String(linked.client.id),
      nameSuffix: 'archive_request',
    });

    try {
      await assert.rejects(
        () => new ClientsService(prisma).remove(linked.client.id, NOW_ARCHIVE),
        () => true
      );
    } finally {
      await dropTrigger();
    }

    const dbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.isArchived, false);
    assert.equal(
      (await prisma.session.findUnique({ where: { id: future.id } })).status,
      'Sắp tới'
    );
    assert.equal(
      (await prisma.rescheduleRequest.findUnique({ where: { id: pending.id } }))
        .status,
      'PENDING'
    );
    assert.ok(
      await prisma.user.findUnique({ where: { clientId: linked.client.id } })
    );
  });

  // ==========================================================
  // Đồng bộ Client Portal (tồn đọng Phase 3)
  // ==========================================================
  test('D6 — /client-portal/sessions dùng chung logic hiệu lực, không trả PENDING đã hết hiệu lực', async () => {
    const linked = await createLinkedClient('D6', {
      packageTotal: 5,
      packageUsed: 0,
      status: 'Đang tập',
    });
    const session = await createSession(
      linked.client.id,
      '2099-12-24',
      STANDARD_TIME_SLOTS[0]
    );
    const pending = await createPendingRequest(
      linked.client.id,
      session,
      '2099-12-25',
      STANDARD_TIME_SLOTS[1]
    );

    // Làm snapshot lệch trực tiếp trong DB, để lại yêu cầu PENDING cũ
    await prisma.session.update({
      where: { id: session.id },
      data: { time: STANDARD_TIME_SLOTS[2] },
    });

    const jwtUser = {
      userId: linked.user.id,
      phone: linked.user.phone,
      role: 'CLIENT',
      clientId: linked.client.id,
      name: linked.client.name,
    };
    const portal = new ClientPortalService(prisma);
    const result = await portal.getSessions(jwtUser, NOW);
    const found = result.rescheduleRequests.find(
      (item) => item.id === pending.id
    );
    assert.equal(found.status, 'INVALIDATED');
    assert.ok(found.invalidatedAt);
    assert.match(found.invalidatedReason, /thay đổi/);

    const dbRequest = await prisma.rescheduleRequest.findUnique({
      where: { id: pending.id },
    });
    assert.equal(dbRequest.status, 'INVALIDATED');
    assert.ok(dbRequest.invalidatedAt);

    // Cùng một nguồn logic với /reschedule-requests
    const listViaService = await new RescheduleRequestsService(
      prisma
    ).findAll(PT_USER, NOW);
    const sameRequest = listViaService.find((item) => item.id === pending.id);
    assert.equal(sameRequest.status, 'INVALIDATED');
    assert.equal(sameRequest.invalidatedReason, found.invalidatedReason);
  });

  test('D7 — Client Portal từ chối hồ sơ đã lưu trữ ở mọi API học viên', async () => {
    const archived = await createLinkedClient('D7', { isArchived: true });
    const jwtUser = {
      userId: archived.user.id,
      phone: archived.user.phone,
      role: 'CLIENT',
      clientId: archived.client.id,
      name: archived.client.name,
    };
    const portal = new ClientPortalService(prisma);

    await assert.rejects(
      () => portal.getProfile(jwtUser),
      (error) => statusOf(error) === 403
    );
    await assert.rejects(
      () => portal.getSessions(jwtUser, NOW),
      (error) => statusOf(error) === 403
    );
    await assert.rejects(
      () => portal.getInbody(jwtUser),
      (error) => statusOf(error) === 403
    );
    await assert.rejects(
      () => portal.sendZaloMessage(jwtUser, { messageText: 'xin chào' }),
      (error) => statusOf(error) === 403
    );
  });
}
