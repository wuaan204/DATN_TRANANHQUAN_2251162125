// ============================================================
// DTO: dữ liệu webhook Zalo giả lập (tin nhắn khách gửi tới PT)
// ============================================================
import { IsNotEmpty, IsString } from 'class-validator';

export class ZaloWebhookDto {
  @IsString()
  @IsNotEmpty({ message: 'Nội dung tin nhắn không được để trống' })
  messageText: string;
}
