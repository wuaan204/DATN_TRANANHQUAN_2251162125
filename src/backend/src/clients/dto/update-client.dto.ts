// ============================================================
// DTO: dữ liệu cập nhật học viên (mọi trường đều tùy chọn)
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

export class UpdateClientDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên học viên không được để trống' })
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Số điện thoại không được để trống' })
  phone?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Mục tiêu không được để trống' })
  goal?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Tổng số buổi phải là số nguyên' })
  @Min(1, { message: 'Tổng số buổi phải lớn hơn 0' })
  packageTotal?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số buổi đã dùng phải là số nguyên' })
  @Min(0, { message: 'Số buổi đã dùng không được âm' })
  packageUsed?: number;

  @IsOptional()
  @IsIn(['Đang tập', 'Tạm nghỉ', 'Hết hạn'], {
    message: 'Trạng thái không hợp lệ',
  })
  status?: string;

  @IsOptional()
  @IsString()
  note?: string;
}
