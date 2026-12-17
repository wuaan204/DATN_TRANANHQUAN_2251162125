// ============================================================
// DTO: dữ liệu tạo học viên mới
// ValidationPipe toàn cục (whitelist + transform) kiểm tra các rule dưới đây
// ============================================================
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateClientDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Tên học viên không được để trống' })
  name: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Số điện thoại không được để trống' })
  phone: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Mục tiêu không được để trống' })
  goal: string;

  // Tổng số buổi của gói (mặc định 24 nếu bỏ trống)
  @IsOptional()
  @IsInt({ message: 'Tổng số buổi phải là số nguyên' })
  @Min(1, { message: 'Tổng số buổi phải lớn hơn 0' })
  packageTotal?: number;

  @IsOptional()
  @IsString()
  note?: string;
}
