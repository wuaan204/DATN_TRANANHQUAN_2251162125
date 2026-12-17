// ============================================================
// DTO: sửa bản ghi InBody (mỗi trường tùy chọn, dùng khi nhập sai số liệu)
// ============================================================
import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class UpdateInBodyDto {
  @IsOptional()
  @IsDateString({}, { message: 'measuredAt phải là ngày ISO hợp lệ' })
  measuredAt?: string;

  @IsOptional()
  @IsNumber(
    { allowNaN: false, allowInfinity: false },
    { message: 'Cân nặng phải là số hữu hạn' },
  )
  @Min(0.1, { message: 'Cân nặng phải lớn hơn 0' })
  weight?: number;

  @IsOptional()
  @IsNumber(
    { allowNaN: false, allowInfinity: false },
    { message: 'Tỷ lệ mỡ phải là số hữu hạn' },
  )
  @Min(0, { message: 'Tỷ lệ mỡ phải từ 0% đến 100%' })
  @Max(100, { message: 'Tỷ lệ mỡ không được vượt quá 100%' })
  bodyFat?: number;

  @IsOptional()
  @IsNumber(
    { allowNaN: false, allowInfinity: false },
    { message: 'Khối lượng cơ phải là số hữu hạn' },
  )
  @Min(0.1, { message: 'Khối lượng cơ phải lớn hơn 0' })
  muscleMass?: number;

  @IsOptional()
  @IsNumber(
    { allowNaN: false, allowInfinity: false },
    { message: 'BMI phải là số hữu hạn' },
  )
  @Min(0.1, { message: 'BMI phải lớn hơn 0' })
  bmi?: number;

  @IsOptional()
  @IsString()
  note?: string;
}
