// ============================================================
// WorkScheduleModule - gom Controller + Service của giờ làm việc
// ============================================================
import { Module } from '@nestjs/common';
import { WorkScheduleController } from './work-schedule.controller';
import { WorkScheduleService } from './work-schedule.service';

@Module({
  controllers: [WorkScheduleController],
  providers: [WorkScheduleService],
})
export class WorkScheduleModule {}
