// ============================================================
// RescheduleRequestsModule - module duyệt yêu cầu đổi lịch
// ============================================================
import { Module } from '@nestjs/common';
import { RescheduleRequestsController } from './reschedule-requests.controller';
import { RescheduleRequestsService } from './reschedule-requests.service';

@Module({
  controllers: [RescheduleRequestsController],
  providers: [RescheduleRequestsService],
})
export class RescheduleRequestsModule {}
