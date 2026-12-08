// ============================================================
// DTO: tạo buổi tập mới
// ============================================================
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { STANDARD_TIME_SLOTS } from '../sessions.constants';

export class CreateSessionDto {
  @Type(() => Number)
  @IsInt({ message: 'clientId phải là số nguyên' })
  @Min(1, { message: 'clientId không hợp lệ' })
  clientId: number;

  // "Hôm nay" | "Ngày mai" | "DD/MM/YYYY"
  @IsString()
  @IsNotEmpty({ message: 'Nhãn ngày không được để trống' })
  dateLabel: string;

  // Ngày thật dạng ISO (tùy chọn) để sắp xếp / kiểm tra trùng
  @IsOptional()
  @IsDateString({}, { message: 'sessionDate phải là ngày ISO hợp lệ' })
  sessionDate?: string;

  // Chỉ chấp nhận 7 khung giờ chuẩn
  @IsIn(STANDARD_TIME_SLOTS, { message: 'Khung giờ không hợp lệ' })
  time: string;

  @IsString()
  @IsNotEmpty({ message: 'Loại buổi tập không được để trống' })
  workoutType: string;

  @IsOptional()
  @IsArray({ message: 'exercises phải là mảng' })
  @IsString({ each: true, message: 'Mỗi bài tập phải là chuỗi' })
  exercises?: string[];

  @IsOptional()
  @IsString()
  note?: string;
}
