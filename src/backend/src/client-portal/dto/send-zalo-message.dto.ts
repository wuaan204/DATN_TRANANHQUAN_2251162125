// ============================================================
// DTO: tin nhắn Zalo OA giả lập do học viên gửi cho PT
// ============================================================
import { IsNotEmpty, IsString } from 'class-validator';

export class SendZaloMessageDto {
  @IsString()
  @IsNotEmpty({ message: 'Nội dung tin nhắn không được để trống' })
  messageText: string;
}
