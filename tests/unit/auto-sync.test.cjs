// ============================================================
// Kiểm thử hành vi cơ chế tự động đồng bộ:
// cấu hình polling, chọn nguồn theo vai trò/màn hình, scheduler,
// race condition guard, focus/lifecycle, backoff, cleanup.
// ============================================================
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ROOT = path.resolve(__dirname, "..", "..");
const SCHEDULER_MODULE = path.join(
  ROOT,
  "src",
  "my-app",
  "src",
  "utils",
  "syncScheduler.mjs"
);

let cachedModule = null;
async function loadSyncModule() {
  if (!cachedModule) {
    cachedModule = await import(pathToFileURL(SCHEDULER_MODULE).href);
  }
  return cachedModule;
}

function flushAsync() {
  return new Promise((resolve) => setImmediate(resolve));
}

function createFakeTimers() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const scheduledDelays = [];

  return {
    now: () => now,
    setTimeoutFn(fn, delay) {
      const id = nextId;
      nextId += 1;
      timers.set(id, { fn, at: now + delay, delay });
      scheduledDelays.push(delay);
      return id;
    },
    clearTimeoutFn(id) {
      timers.delete(id);
    },
    pendingDelays() {
      return [...timers.values()].map((timer) => timer.delay);
    },
    async advance(ms) {
      const target = now + ms;
      while (true) {
        let due = null;
        for (const [id, timer] of timers.entries()) {
          if (timer.at > target) continue;
          if (
            !due ||
            timer.at < due.timer.at ||
            (timer.at === due.timer.at && id < due.id)
          ) {
            due = { id, timer };
          }
        }
        if (!due) break;
        now = due.timer.at;
        timers.delete(due.id);
        due.timer.fn();
        await flushAsync();
        await flushAsync();
      }
      now = target;
      await flushAsync();
    },
  };
}

function createEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(eventName, handler) {
      if (!listeners.has(eventName)) listeners.set(eventName, new Set());
      listeners.get(eventName).add(handler);
    },
    removeEventListener(eventName, handler) {
      if (listeners.has(eventName)) {
        listeners.get(eventName).delete(handler);
      }
    },
    dispatch(eventName) {
      const handlers = listeners.get(eventName);
      if (!handlers) return;
      [...handlers].forEach((handler) => handler());
    },
    listenerCount(eventName) {
      if (!eventName) {
        let total = 0;
        listeners.forEach((set) => {
          total += set.size;
        });
        return total;
      }
      const set = listeners.get(eventName);
      return set ? set.size : 0;
    },
  };
}

function createZaloEmitter() {
  const listeners = new Map();
  return {
    on(eventName, handler) {
      if (!listeners.has(eventName)) listeners.set(eventName, new Set());
      listeners.get(eventName).add(handler);
    },
    off(eventName, handler) {
      if (listeners.has(eventName)) listeners.get(eventName).delete(handler);
    },
    emit(eventName) {
      const handlers = listeners.get(eventName);
      if (!handlers) return;
      [...handlers].forEach((handler) => handler());
    },
    listenerCount() {
      let total = 0;
      listeners.forEach((set) => {
        total += set.size;
      });
      return total;
    },
  };
}

test("Cấu hình polling tập trung mặc định 2.000ms và nguồn dữ liệu tối giản theo vai trò/màn hình", async () => {
  const { SYNC_CONFIG, getSyncSources } = await loadSyncModule();
  assert.equal(SYNC_CONFIG.pollingIntervalMs, 2000);

  // PT: badge dùng chung luôn có clients; mỗi màn hình chỉ thêm nguồn liên quan
  assert.deepEqual(getSyncSources("PT", "/"), ["clients", "dashboard", "sessions"]);
  assert.deepEqual(getSyncSources("PT", "/clients"), ["clients", "sessions"]);
  assert.deepEqual(getSyncSources("PT", "/workouts"), [
    "clients",
    "sessions",
    "rescheduleRequests",
    "workSchedule",
  ]);
  assert.deepEqual(getSyncSources("PT", "/progress"), ["clients", "inbody"]);
  assert.deepEqual(getSyncSources("PT", "/client-detail"), [
    "clients",
    "sessions",
    "selectedClientDetail",
  ]);
  assert.equal(getSyncSources("PT", "/workouts").length < 6, true);

  // CLIENT: luôn có profile cho trạng thái PT tiếp nhận; không gọi API admin/work-schedule
  const clientHome = getSyncSources("CLIENT", "/client/home");
  const clientSessions = getSyncSources("CLIENT", "/client/sessions");
  const clientInbody = getSyncSources("CLIENT", "/client/inbody");
  const clientProfile = getSyncSources("CLIENT", "/client/profile");
  assert.deepEqual(clientHome, ["portalProfile", "portalSessions"]);
  assert.deepEqual(clientSessions, [
    "portalProfile",
    "portalSessions",
    "rescheduleRequests",
  ]);
  assert.deepEqual(clientInbody, ["portalProfile", "portalInbody"]);
  assert.deepEqual(clientProfile, ["portalProfile"]);
  for (const sources of [
    clientHome,
    clientSessions,
    clientInbody,
    clientProfile,
  ]) {
    assert.equal(sources.includes("workSchedule"), false);
    assert.equal(sources.includes("clients"), false);
    assert.equal(sources.includes("dashboard"), false);
    assert.equal(sources.length < 4, true);
  }
});

test("Race guard: response cũ không thể ghi đè response mới", async () => {
  const { createLatestRequestGuard } = await loadSyncModule();
  const guard = createLatestRequestGuard();
  const requestA = guard.next();
  const requestB = guard.next();
  assert.equal(guard.isLatest(requestA), false);
  assert.equal(guard.isLatest(requestB), true);

  guard.invalidate();
  assert.equal(guard.isLatest(requestB), false);

  const requestC = guard.next();
  assert.equal(guard.isLatest(requestC), true);
});

test("Scheduler polling 2s, không chạy chồng request và gộp trigger trùng lặp", async () => {
  const { createSyncScheduler } = await loadSyncModule();
  const timers = createFakeTimers();
  const calls = [];
  let releaseFirst;
  let firstPending = false;

  const scheduler = createSyncScheduler({
    setTimeoutFn: timers.setTimeoutFn,
    clearTimeoutFn: timers.clearTimeoutFn,
    runSync(reason) {
      calls.push(reason);
      if (!firstPending) {
        firstPending = true;
        return new Promise((resolve) => {
          releaseFirst = resolve;
        });
      }
      return Promise.resolve(true);
    },
  });

  scheduler.start();
  assert.equal(calls.length, 0);
  assert.deepEqual(timers.pendingDelays(), [2000]);

  await timers.advance(2000);
  assert.equal(calls.length, 1);
  assert.equal(scheduler.isInFlight(), true);

  // Nhiều trigger khi request cũ đang bay -> chỉ gộp thành 1 lần chạy lại
  scheduler.triggerNow("focus");
  scheduler.triggerNow("focus");
  scheduler.triggerNow("visible");
  assert.equal(calls.length, 1);

  releaseFirst(true);
  await flushAsync();
  await flushAsync();
  assert.equal(calls.length, 2);
  assert.equal(calls[1], "visible");
  assert.deepEqual(timers.pendingDelays(), [2000]);

  scheduler.stop();
  assert.deepEqual(timers.pendingDelays(), []);
});

test("Scheduler thử lại ngay sau khi request cũ hoàn tất để không mất refresh on focus", async () => {
  const { createSyncScheduler } = await loadSyncModule();
  const timers = createFakeTimers();
  const calls = [];
  let resolveOld;

  const scheduler = createSyncScheduler({
    setTimeoutFn: timers.setTimeoutFn,
    clearTimeoutFn: timers.clearTimeoutFn,
    runSync(reason) {
      calls.push(reason);
      if (calls.length === 1) {
        return new Promise((resolve) => {
          resolveOld = resolve;
        });
      }
      return Promise.resolve(true);
    },
  });

  scheduler.start();
  await timers.advance(2000);
  assert.equal(calls.length, 1);

  // Người dùng quay lại tab khi request polling cũ chưa xong
  const pending = scheduler.triggerNow("focus");
  assert.equal(calls.length, 1);

  resolveOld(true);
  await pending;
  await flushAsync();
  assert.equal(calls.length, 2);
  assert.equal(calls[1], "focus");
  scheduler.stop();
});

test("Lifecycle burst: visibilitychange + focus liền nhau chỉ tạo 1 request", async () => {
  const { createSyncScheduler, bindSyncLifecycle } = await loadSyncModule();
  const timers = createFakeTimers();
  const documentTarget = createEventTarget();
  documentTarget.visibilityState = "visible";
  const windowTarget = createEventTarget();
  let calls = 0;
  let release;

  const scheduler = createSyncScheduler({
    now: timers.now,
    setTimeoutFn: timers.setTimeoutFn,
    clearTimeoutFn: timers.clearTimeoutFn,
    runSync() {
      calls += 1;
      if (calls === 1) {
        return new Promise((resolve) => {
          release = resolve;
        });
      }
      return Promise.resolve(true);
    },
  });
  const lifecycle = bindSyncLifecycle({
    scheduler,
    documentObj: documentTarget,
    windowObj: windowTarget,
  });
  scheduler.start();

  documentTarget.dispatch("visibilitychange");
  windowTarget.dispatch("focus");
  windowTarget.dispatch("pageshow");
  await flushAsync();
  assert.equal(calls, 1);

  release(true);
  await flushAsync();
  await flushAsync();
  assert.equal(calls, 1);
  assert.deepEqual(timers.pendingDelays(), [2000]);

  lifecycle.cleanup();
  scheduler.stop();
});

test("Scheduler backoff tăng dần khi lỗi và reset về 2s khi thành công", async () => {
  const { createSyncScheduler, computeBackoffDelayMs } =
    await loadSyncModule();
  assert.equal(computeBackoffDelayMs(0), 2000);
  assert.equal(computeBackoffDelayMs(1), 4000);
  assert.equal(computeBackoffDelayMs(2), 8000);
  assert.equal(computeBackoffDelayMs(3), 16000);
  assert.equal(computeBackoffDelayMs(4), 30000);
  assert.equal(computeBackoffDelayMs(10), 30000);

  const timers = createFakeTimers();
  let attempts = 0;
  const scheduler = createSyncScheduler({
    setTimeoutFn: timers.setTimeoutFn,
    clearTimeoutFn: timers.clearTimeoutFn,
    runSync() {
      attempts += 1;
      if (attempts <= 4) throw new Error("network down");
      return Promise.resolve(true);
    },
  });

  scheduler.start();
  await timers.advance(2000);
  assert.equal(attempts, 1);
  assert.deepEqual(timers.pendingDelays(), [4000]);

  await timers.advance(4000);
  assert.equal(attempts, 2);
  assert.deepEqual(timers.pendingDelays(), [8000]);

  await timers.advance(8000);
  assert.equal(attempts, 3);
  assert.deepEqual(timers.pendingDelays(), [16000]);

  await timers.advance(16000);
  assert.equal(attempts, 4);
  assert.deepEqual(timers.pendingDelays(), [30000]);

  await timers.advance(30000);
  assert.equal(attempts, 5);
  assert.equal(scheduler.getFailureCount(), 0);
  assert.deepEqual(timers.pendingDelays(), [2000]);
  scheduler.stop();
});

test("Scheduler tạm nhường khi mutation/full refresh đang chạy rồi tự thử lại", async () => {
  const { createSyncScheduler } = await loadSyncModule();
  const timers = createFakeTimers();
  let canRun = false;
  let calls = 0;

  const scheduler = createSyncScheduler({
    setTimeoutFn: timers.setTimeoutFn,
    clearTimeoutFn: timers.clearTimeoutFn,
    shouldRun: () => canRun,
    runSync() {
      calls += 1;
      return Promise.resolve(true);
    },
  });

  scheduler.start();
  await timers.advance(2000);
  assert.equal(calls, 0);
  assert.equal(scheduler.getFailureCount(), 0);
  assert.deepEqual(timers.pendingDelays(), [250]);

  canRun = true;
  await timers.advance(250);
  assert.equal(calls, 1);
  assert.deepEqual(timers.pendingDelays(), [2000]);
  scheduler.stop();
});

test("Lifecycle: ẩn tab/Zalo pause dừng polling, quay lại visible/resume refresh ngay, cleanup gỡ listener", async () => {
  const { createSyncScheduler, bindSyncLifecycle } = await loadSyncModule();
  const timers = createFakeTimers();
  const documentTarget = createEventTarget();
  documentTarget.visibilityState = "visible";
  const windowTarget = createEventTarget();
  const zaloEmitter = createZaloEmitter();
  const appEvents = {
    AppPaused: "h5.event.paused",
    AppResumed: "h5.event.resumed",
  };
  const calls = [];
  let releaseSlow;

  const scheduler = createSyncScheduler({
    setTimeoutFn: timers.setTimeoutFn,
    clearTimeoutFn: timers.clearTimeoutFn,
    runSync(reason) {
      calls.push(reason);
      if (calls.length === 1) {
        return new Promise((resolve) => {
          releaseSlow = resolve;
        });
      }
      return Promise.resolve(true);
    },
  });

  const lifecycle = bindSyncLifecycle({
    scheduler,
    documentObj: documentTarget,
    windowObj: windowTarget,
    zaloEvents: zaloEmitter,
    appEvents,
  });

  assert.equal(lifecycle.isActive(), true);
  scheduler.start();
  await timers.advance(2000);
  assert.equal(calls.length, 1);

  // Tab ẩn khi request cũ còn đang bay: request xong không lên lịch tiếp
  documentTarget.visibilityState = "hidden";
  documentTarget.dispatch("visibilitychange");
  releaseSlow(true);
  await flushAsync();
  await flushAsync();
  await timers.advance(10000);
  assert.equal(calls.length, 1);
  assert.deepEqual(timers.pendingDelays(), []);

  // Quay lại tab -> refresh ngay lập tức
  documentTarget.visibilityState = "visible";
  documentTarget.dispatch("visibilitychange");
  await flushAsync();
  await flushAsync();
  assert.equal(calls.length, 2);
  assert.equal(calls[1], "visible");
  assert.deepEqual(timers.pendingDelays(), [2000]);

  // Focus thường xuyên không tạo timer trùng lặp
  const previousTimerCount = timers.pendingDelays().length;
  windowTarget.dispatch("focus");
  await flushAsync();
  await flushAsync();
  assert.equal(calls.length, 3);
  assert.equal(calls[2], "focus");
  assert.equal(timers.pendingDelays().length, previousTimerCount);

  // Zalo chạy nền -> dừng; Zalo resumed -> refresh ngay
  zaloEmitter.emit(appEvents.AppPaused);
  await timers.advance(10000);
  assert.equal(calls.length, 3);
  assert.deepEqual(timers.pendingDelays(), []);

  zaloEmitter.emit(appEvents.AppResumed);
  await flushAsync();
  await flushAsync();
  assert.equal(calls.length, 4);
  assert.equal(calls[3], "zalo-resume");

  // Cleanup: gỡ toàn bộ listener + timer, không phát sinh request sau đó
  lifecycle.cleanup();
  scheduler.stop();
  assert.equal(documentTarget.listenerCount("visibilitychange"), 0);
  assert.equal(windowTarget.listenerCount("focus"), 0);
  assert.equal(windowTarget.listenerCount("pageshow"), 0);
  assert.equal(windowTarget.listenerCount("online"), 0);
  assert.equal(zaloEmitter.listenerCount(), 0);
  assert.deepEqual(timers.pendingDelays(), []);

  const callsBeforeCleanupDispatch = calls.length;
  windowTarget.dispatch("focus");
  zaloEmitter.emit(appEvents.AppResumed);
  await timers.advance(5000);
  assert.equal(calls.length, callsBeforeCleanupDispatch);
});
