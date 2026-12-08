// ============================================================
// DTO: PT chặn một ngày nghỉ hoặc một khung giờ cụ thể
// ============================================================
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { BLOCKED_SLOT_OPTIONS } from '../work-schedule.constants';

export class CreateBlockedSlotDto {
  // "Hôm nay" | "Ngày mai" | "DD/MM/YYYY"
  @IsString()
  @IsNotEmpty({ message: 'Nhãn ngày không được để trống' })
  dateLabel: string;

  // "ALL" hoặc 1 trong 7 khung giờ chuẩn
  @IsIn(BLOCKED_SLOT_OPTIONS, {
    message: 'Thời gian phải là "ALL" hoặc một khung giờ chuẩn',
  })
  time: string;

  // Lý do nghỉ / bận (không bắt buộc)
  @IsOptional()
  @IsString()
  reason?: string;
}
