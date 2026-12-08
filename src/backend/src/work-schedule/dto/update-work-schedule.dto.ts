// ============================================================
// DTO: cập nhật giờ làm việc cho cả 7 ngày trong tuần
// ============================================================
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { STANDARD_TIME_SLOTS } from '../../sessions/sessions.constants';

// Cấu hình của 1 ngày
export class UpdateWorkScheduleItemDto {
  // 0 = CN, 1 = T2 ... 6 = T7 (khớp JS Date.getDay())
  @Type(() => Number)
  @IsInt({ message: 'dayOfWeek phải là số nguyên' })
  @Min(0, { message: 'dayOfWeek phải từ 0 đến 6' })
  @Max(6, { message: 'dayOfWeek phải từ 0 đến 6' })
  dayOfWeek: number;

  @IsBoolean({ message: 'isWorking phải là true/false' })
  isWorking: boolean;

  // Chỉ chấp nhận các khung giờ chuẩn
  @IsArray({ message: 'activeSlots phải là mảng' })
  @IsString({ each: true, message: 'Mỗi khung giờ phải là chuỗi' })
  @IsIn(STANDARD_TIME_SLOTS, {
    each: true,
    message: 'Khung giờ không hợp lệ',
  })
  activeSlots: string[];
}

// Body của PUT /api/work-schedule
export class UpdateWorkScheduleDto {
  // Bắt buộc gửi đủ 7 ngày để cập nhật nguyên tử
  @IsArray({ message: 'schedules phải là mảng' })
  @ArrayMinSize(7, { message: 'Phải gửi đủ 7 ngày' })
  @ArrayMaxSize(7, { message: 'Chỉ được gửi 7 ngày' })
  @ValidateNested({ each: true })
  @Type(() => UpdateWorkScheduleItemDto)
  schedules: UpdateWorkScheduleItemDto[];
}
