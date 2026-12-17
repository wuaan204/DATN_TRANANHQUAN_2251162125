// ============================================================
// DTO: tạo bản ghi InBody mới
// Chỉ dùng các trường thực sự có trong schema InBodyRecord:
// measuredAt, weight, bodyFat, muscleMass, bmi, note.
// ============================================================
import {
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateInBodyDto {
  @IsInt({ message: 'clientId phải là số nguyên' })
  @Min(1, { message: 'clientId không hợp lệ' })
  clientId: number;

  @IsOptional()
  @IsDateString({}, { message: 'measuredAt phải là ngày ISO hợp lệ' })
  measuredAt?: string;

  @IsNumber(
    { allowNaN: false, allowInfinity: false },
    { message: 'Cân nặng phải là số hữu hạn' },
  )
  @Min(0.1, { message: 'Cân nặng phải lớn hơn 0' })
  weight: number;

  @IsNumber(
    { allowNaN: false, allowInfinity: false },
    { message: 'Tỷ lệ mỡ phải là số hữu hạn' },
  )
  @Min(0, { message: 'Tỷ lệ mỡ phải từ 0% đến 100%' })
  @Max(100, { message: 'Tỷ lệ mỡ không được vượt quá 100%' })
  bodyFat: number;

  @IsNumber(
    { allowNaN: false, allowInfinity: false },
    { message: 'Khối lượng cơ phải là số hữu hạn' },
  )
  @Min(0.1, { message: 'Khối lượng cơ phải lớn hơn 0' })
  muscleMass: number;

  @IsNumber(
    { allowNaN: false, allowInfinity: false },
    { message: 'BMI phải là số hữu hạn' },
  )
  @Min(0.1, { message: 'BMI phải lớn hơn 0' })
  bmi: number;

  @IsOptional()
  @IsString()
  note?: string;
}
