-- Phase 1D: Data integrity constraints and concurrency-adjacent indexes.
-- PostgreSQL-specific CHECK constraints and partial unique indexes are written
-- in SQL because Prisma Schema does not represent them fully.
-- Legacy columns (Session.dateLabel/sessionDate, RescheduleRequest.requestedDateLabel,
-- BlockedSlot.normalizedDate) are intentionally retained.

-- ============================================================
-- Session
-- ============================================================
ALTER TABLE "Session"
  ALTER COLUMN "sessionDateCanonical" SET NOT NULL;

ALTER TABLE "Session"
  ADD CONSTRAINT "Session_status_allowed"
    CHECK ("status" IN ('Sắp tới', 'Đã hoàn thành', 'Đã hủy', 'Vắng mặt')),
  ADD CONSTRAINT "Session_reminder_status_allowed"
    CHECK ("reminderStatus" IN ('Chưa nhắc', 'Đã nhắc'));

-- Một ngày + khung giờ chỉ có tối đa một buổi đang Sắp tới.
-- Các buổi đã kết thúc/hủy vẫn giữ lịch sử và không bị index này chặn.
CREATE UNIQUE INDEX "Session_active_slot_unique"
  ON "Session" ("sessionDateCanonical", "time")
  WHERE "status" = 'Sắp tới';

-- ============================================================
-- RescheduleRequest
-- ============================================================
ALTER TABLE "RescheduleRequest"
  ALTER COLUMN "requestedDate" SET NOT NULL,
  ALTER COLUMN "originalSessionDate" SET NOT NULL,
  ALTER COLUMN "originalTime" SET NOT NULL;

ALTER TABLE "RescheduleRequest"
  ADD CONSTRAINT "RescheduleRequest_status_allowed"
    CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED', 'INVALIDATED'));

-- Mỗi buổi tập chỉ có tối đa một yêu cầu PENDING; lịch sử đã kết thúc được phép nhiều.
CREATE UNIQUE INDEX "RescheduleRequest_one_pending_per_session"
  ON "RescheduleRequest" ("sessionId")
  WHERE "status" = 'PENDING';

-- ============================================================
-- Client
-- ============================================================
ALTER TABLE "Client"
  ADD CONSTRAINT "Client_package_total_positive"
    CHECK ("packageTotal" >= 1),
  ADD CONSTRAINT "Client_package_used_nonnegative"
    CHECK ("packageUsed" >= 0),
  ADD CONSTRAINT "Client_package_used_not_over_total"
    CHECK ("packageUsed" <= "packageTotal"),
  ADD CONSTRAINT "Client_zalo_revision_nonnegative"
    CHECK ("zaloRevision" >= 0);

-- ============================================================
-- BlockedSlot
-- ============================================================
ALTER TABLE "BlockedSlot"
  ALTER COLUMN "blockedDate" SET NOT NULL;

ALTER TABLE "BlockedSlot"
  ADD CONSTRAINT "BlockedSlot_time_allowed"
    CHECK ("time" = 'ALL' OR "time" IN (
      '06:30 - 07:30', '07:45 - 08:45', '09:00 - 10:00',
      '14:00 - 15:00', '16:00 - 17:00', '18:00 - 19:00', '19:30 - 20:30'
    ));

-- Unique theo ngày chuẩn + khung giờ; vẫn cho phép time = 'ALL'.
CREATE UNIQUE INDEX "BlockedSlot_blockedDate_time_key"
  ON "BlockedSlot" ("blockedDate", "time");

-- ============================================================
-- InteractionLog
-- ============================================================
ALTER TABLE "InteractionLog"
  ADD CONSTRAINT "InteractionLog_kind_allowed"
    CHECK ("kind" IS NULL OR "kind" IN (
      'INTERNAL_NOTE', 'CLIENT_CONTACT', 'SESSION_EVENT', 'SYSTEM_EVENT'
    )),
  ADD CONSTRAINT "InteractionLog_event_type_allowed"
    CHECK ("eventType" IS NULL OR "eventType" IN (
      'NOTE_CREATED', 'CONTACT_SENT', 'CONTACT_CONFIRMED',
      'REMINDER_CONFIRMED', 'SESSION_COMPLETED',
      'RESCHEDULE_APPROVED', 'RESCHEDULE_REJECTED'
    )),
  ADD CONSTRAINT "InteractionLog_kind_event_pair"
    CHECK (("kind" IS NULL) = ("eventType" IS NULL));
