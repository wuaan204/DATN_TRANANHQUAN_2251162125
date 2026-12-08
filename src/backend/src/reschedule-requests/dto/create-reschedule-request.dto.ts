// ============================================================
// DTO: học viên gửi yêu cầu đổi lịch
// sessionId phải thuộc về chính học viên đang đăng nhập (kiểm tra ở Service)
// ============================================================
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { STANDARD_TIME_SLOTS } from '../../sessions/sessions.constants';

export class CreateRescheduleRequestDto {
  @Type(() => Number)
  @IsInt({ message: 'sessionId phải là số nguyên' })
  @Min(1, { message: 'sessionId không hợp lệ' })
  sessionId: number;

  // "Hôm nay" | "Ngày mai" | "DD/MM/YYYY"
  @IsString()
  @IsNotEmpty({ message: 'Nhãn ngày không được để trống' })
  requestedDateLabel: string;

  // Chỉ chấp nhận 7 khung giờ chuẩn
  @IsIn(STANDARD_TIME_SLOTS, { message: 'Khung giờ không hợp lệ' })
  requestedTime: string;

  @IsOptional()
  @IsString()
  reason?: string;
}
