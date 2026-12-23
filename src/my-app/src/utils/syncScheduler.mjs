// ============================================================
// Cấu hình & scheduler đồng bộ dữ liệu tập trung.
// Phần này tách khỏi React để có thể kiểm thử hành vi thực tế
// (timer, backoff, lifecycle, race condition) bằng node:test.
// ============================================================

export const SYNC_CONFIG = {
  pollingIntervalMs: 2000,
  maxBackoffMs: 30000,
  backoffMultiplier: 2,
  busyRetryMs: 250,
  coalesceWindowMs: 300,
};

// Thời gian chờ sau mỗi lần đồng bộ thất bại:
// lần 1 -> 4s, lần 2 -> 8s, ... tối đa maxBackoffMs. Thành công reset về 2s.
export function computeBackoffDelayMs(failureCount, config = SYNC_CONFIG) {
  if (!failureCount || failureCount <= 0) return config.pollingIntervalMs;
  const multiplier = config.backoffMultiplier || 2;
  const raw = config.pollingIntervalMs * multiplier ** failureCount;
  return Math.min(raw, config.maxBackoffMs);
}

// Các nguồn dữ liệu được polling theo vai trò + màn hình đang hoạt động.
// Chỉ dùng API hiện có, không thay đổi backend.
export function normalizeSyncPath(pathname) {
  const raw = String(pathname || "/").split("?")[0].split("#")[0];
  if (!raw || raw === "/") return "/";
  return raw.endsWith("/") ? raw.slice(0, -1) : raw;
}

export function getSyncSources(role, pathname) {
  const path = normalizeSyncPath(pathname);

  if (role === "CLIENT") {
    // Hồ sơ luôn được poll để trạng thái tiếp nhận Zalo của PT cập nhật ở mọi tab.
    const sources = ["portalProfile"];
    if (path === "/client/home") {
      sources.push("portalSessions");
    } else if (path === "/client/sessions") {
      sources.push("portalSessions", "rescheduleRequests");
    } else if (path === "/client/inbody") {
      sources.push("portalInbody");
    } else if (path === "/client/profile") {
      // Chỉ cần hồ sơ (đã có ở trên).
    } else {
      // Đường dẫn chưa chuẩn hóa (đang chuyển về /client/home).
      sources.push("portalSessions");
    }
    return sources;
  }

  // PT: danh sách học viên luôn được poll vì sidebar/bottom nav dùng cho
  // badge cảnh báo dùng chung (chờ Zalo, vắng lâu, sắp hết gói).
  const sources = ["clients"];
  if (path === "/") {
    sources.push("dashboard", "sessions");
  } else if (path === "/clients" || path === "/client-detail") {
    sources.push("sessions");
    if (path === "/client-detail") sources.push("selectedClientDetail");
  } else if (path === "/workouts") {
    sources.push("sessions", "rescheduleRequests", "workSchedule");
  } else if (path === "/workout-detail" || path === "/workout-add") {
    sources.push("sessions");
  } else if (path === "/progress") {
    sources.push("inbody");
  }
  return sources;
}

// Guard chống response cũ ghi đè response mới.
export function createLatestRequestGuard() {
  let sequence = 0;
  return {
    next() {
      sequence += 1;
      return sequence;
    },
    isLatest(token) {
      return token === sequence;
    },
    invalidate() {
      sequence += 1;
    },
  };
}

// ============================================================
// Scheduler: 1 timer duy nhất, 1 request đồng bộ tại một thời điểm.
// - trigger khi đang có request sẽ được xếp hàng (pending) và chạy lại ngay
//   sau khi request hiện tại kết thúc => không bỏ mất refresh on focus.
// - Lỗi -> backoff tăng dần; thành công -> reset.
// - shouldRun=false (đang có mutation/full refresh) -> chờ ngắn rồi thử lại,
//   không bắn request song song và không tính là lỗi.
// ============================================================
function isLifecycleReason(reason) {
  return (
    reason === "visible" ||
    reason === "focus" ||
    reason === "pageshow" ||
    reason === "online" ||
    reason === "zalo-resume" ||
    reason === "resume"
  );
}

export function createSyncScheduler({
  runSync,
  shouldRun = null,
  intervalMs = SYNC_CONFIG.pollingIntervalMs,
  maxBackoffMs = SYNC_CONFIG.maxBackoffMs,
  busyRetryMs = SYNC_CONFIG.busyRetryMs,
  coalesceWindowMs = SYNC_CONFIG.coalesceWindowMs,
  now = () => Date.now(),
  setTimeoutFn = (fn, ms) => setTimeout(fn, ms),
  clearTimeoutFn = (id) => clearTimeout(id),
}) {
  const config = {
    pollingIntervalMs: intervalMs,
    maxBackoffMs,
    backoffMultiplier: SYNC_CONFIG.backoffMultiplier,
  };

  let started = false;
  let stopped = false;
  let visible = true;
  let timerId = null;
  let inFlight = null;
  let inFlightReason = null;
  let inFlightStartedAt = 0;
  let pendingReason = null;
  let failureCount = 0;

  function clearTimer() {
    if (timerId !== null) {
      clearTimeoutFn(timerId);
      timerId = null;
    }
  }

  function schedule(delayMs) {
    if (stopped || !started || !visible) return;
    clearTimer();
    timerId = setTimeoutFn(() => {
      timerId = null;
      trigger("poll");
    }, delayMs);
  }

  async function runLoop(firstReason) {
    let reason = firstReason;
    while (reason && !stopped && visible) {
      if (shouldRun && !shouldRun()) {
        schedule(busyRetryMs);
        return;
      }

      inFlightReason = reason;
      inFlightStartedAt = now();

      let ok = false;
      try {
        const result = await runSync(reason);
        ok = result !== false;
      } catch (error) {
        ok = false;
      }

      if (stopped || !visible) return;

      if (ok) failureCount = 0;
      else failureCount += 1;

      const nextReason = pendingReason;
      pendingReason = null;
      if (nextReason) {
        reason = nextReason;
        continue;
      }
      reason = null;
    }

    if (!stopped && visible) {
      schedule(computeBackoffDelayMs(failureCount, config));
    }
  }

  function trigger(reason) {
    if (stopped || !started || !visible) return Promise.resolve();

    if (inFlight) {
      // Cùng một đợt quay lại tab (visibilitychange + focus + pageshow bắn liền
      // nhau): request lifecycle vừa bắt đầu đã lấy dữ liệu mới nên gộp luôn.
      const sameBurst =
        isLifecycleReason(reason) &&
        isLifecycleReason(inFlightReason) &&
        now() - inFlightStartedAt < coalesceWindowMs;
      if (sameBurst) return inFlight;

      // Request cũ (polling/detail/route khác) đang bay -> phải chạy lại ngay
      // sau khi nó kết thúc để không bỏ mất trigger quay lại tab.
      pendingReason = reason;
      return inFlight;
    }

    clearTimer();
    const run = runLoop(reason);
    inFlight = run;
    run.finally(() => {
      if (inFlight === run) {
        inFlight = null;
        inFlightReason = null;
      }
    });
    return run;
  }

  return {
    start() {
      if (started && !stopped) return;
      stopped = false;
      started = true;
      visible = true;
      failureCount = 0;
      schedule(intervalMs);
    },
    pause() {
      visible = false;
      pendingReason = null;
      clearTimer();
    },
    resume(reason = "resume") {
      if (stopped || !started) return Promise.resolve();
      visible = true;
      return trigger(reason);
    },
    triggerNow(reason = "focus") {
      return trigger(reason);
    },
    stop() {
      stopped = true;
      started = false;
      visible = false;
      pendingReason = null;
      clearTimer();
    },
    getFailureCount() {
      return failureCount;
    },
    getPendingReason() {
      return pendingReason;
    },
    isInFlight() {
      return Boolean(inFlight);
    },
  };
}

// ============================================================
// Gắn lifecycle trình duyệt + Zalo Mini App vào scheduler.
// - Tab hidden / Zalo AppPaused -> pause (hủy timer).
// - Tab visible / focus / pageshow / Zalo AppResumed -> refresh ngay.
// - Trả về cleanup để gỡ toàn bộ listener.
// ============================================================
export function bindSyncLifecycle({
  scheduler,
  documentObj = typeof document !== "undefined" ? document : null,
  windowObj = typeof window !== "undefined" ? window : null,
  zaloEvents = null,
  appEvents = null,
}) {
  let zaloPaused = false;

  function documentVisible() {
    if (!documentObj) return true;
    if (typeof documentObj.visibilityState === "string") {
      return documentObj.visibilityState !== "hidden";
    }
    if (typeof documentObj.hidden === "boolean") {
      return !documentObj.hidden;
    }
    return true;
  }

  function isActive() {
    return !zaloPaused && documentVisible();
  }

  function handleVisibilityChange() {
    if (isActive()) scheduler.resume("visible");
    else scheduler.pause();
  }

  function handleFocus() {
    if (isActive()) scheduler.resume("focus");
  }

  function handlePageShow() {
    if (isActive()) scheduler.resume("pageshow");
  }

  function handleOnline() {
    if (isActive()) scheduler.resume("online");
  }

  function handleZaloPause() {
    zaloPaused = true;
    scheduler.pause();
  }

  function handleZaloResume() {
    zaloPaused = false;
    if (isActive()) scheduler.resume("zalo-resume");
    else scheduler.pause();
  }

  const listeners = [];
  function addListener(target, eventName, handler) {
    if (!target || typeof target.addEventListener !== "function") return;
    target.addEventListener(eventName, handler);
    listeners.push([target, eventName, handler]);
  }

  addListener(documentObj, "visibilitychange", handleVisibilityChange);
  addListener(windowObj, "focus", handleFocus);
  addListener(windowObj, "pageshow", handlePageShow);
  addListener(windowObj, "online", handleOnline);

  let zaloListenerBound = false;
  const hasZaloEvents =
    zaloEvents &&
    typeof zaloEvents.on === "function" &&
    typeof zaloEvents.off === "function" &&
    appEvents;
  if (hasZaloEvents) {
    try {
      zaloEvents.on(appEvents.AppPaused, handleZaloPause);
      zaloEvents.on(appEvents.AppResumed, handleZaloResume);
      zaloListenerBound = true;
    } catch (error) {
      zaloListenerBound = false;
    }
  }

  return {
    isActive,
    cleanup() {
      listeners.forEach(([target, eventName, handler]) => {
        try {
          target.removeEventListener(eventName, handler);
        } catch (error) {
          // Môi trường không hỗ trợ removeEventListener -> bỏ qua
        }
      });
      listeners.length = 0;
      if (zaloListenerBound) {
        try {
          zaloEvents.off(appEvents.AppPaused, handleZaloPause);
          zaloEvents.off(appEvents.AppResumed, handleZaloResume);
        } catch (error) {
          // Bỏ qua lỗi cleanup Zalo
        }
        zaloListenerBound = false;
      }
    },
  };
}
