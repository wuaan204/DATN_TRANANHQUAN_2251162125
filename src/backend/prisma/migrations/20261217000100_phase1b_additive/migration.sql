-- AlterTable
ALTER TABLE "BlockedSlot" ADD COLUMN     "blockedDate" DATE;

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "zaloRevision" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "InteractionLog" ADD COLUMN     "eventType" TEXT,
ADD COLUMN     "kind" TEXT;

-- AlterTable
ALTER TABLE "RescheduleRequest" ADD COLUMN     "invalidatedAt" TIMESTAMP(3),
ADD COLUMN     "invalidatedReason" TEXT,
ADD COLUMN     "originalSessionDate" DATE,
ADD COLUMN     "originalTime" TEXT,
ADD COLUMN     "requestedDate" DATE;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "reminderStatus" TEXT NOT NULL DEFAULT 'Chưa nhắc',
ADD COLUMN     "sessionDateCanonical" DATE;

-- CreateIndex
CREATE INDEX "BlockedSlot_blockedDate_idx" ON "BlockedSlot"("blockedDate");

-- CreateIndex
CREATE INDEX "RescheduleRequest_sessionId_status_idx" ON "RescheduleRequest"("sessionId", "status");

-- CreateIndex
CREATE INDEX "Session_sessionDateCanonical_time_idx" ON "Session"("sessionDateCanonical", "time");
