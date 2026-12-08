// ============================================================
// DTO: đổi lịch buổi tập
// ============================================================
import { IsIn, IsNotEmpty, IsString } from 'class-validator';
import { STANDARD_TIME_SLOTS } from '../sessions.constants';

export class RescheduleSessionDto {
  // "Hôm nay" | "Ngày mai" | "DD/MM/YYYY"
  @IsString()
  @IsNotEmpty({ message: 'Nhãn ngày không được để trống' })
  dateLabel: string;

  // Khung giờ mới phải nằm trong 7 khung chuẩn
  @IsIn(STANDARD_TIME_SLOTS, { message: 'Khung giờ không hợp lệ' })
  time: string;
}
