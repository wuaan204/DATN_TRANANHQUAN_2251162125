import React, { useEffect, useState } from "react";
import { useAppContext } from "../../context/AppContext";
import { formatZaloTimeLabel } from "../../utils/dateHelper";

// 3 tin nhắn mẫu để học viên bấm nhanh trong lúc demo
const SAMPLE_MESSAGES = [
  "Em xin phép đến muộn 10 phút buổi tập hôm nay ạ",
  "PT tư vấn giúp em thực đơn tuần này nhé",
  "Hôm nay em tập xong thấy hơi căng cơ",
];

// ============================================================
// Panel giả lập Zalo OA: học viên gửi tin nhắn 1 chiều sang CRM của PT
// Dùng HTML + Tailwind thuần (không dùng Modal của zmp-ui)
// ============================================================
export default function ClientZaloMessagePanel({ open, onClose }) {
  const { clientPortalProfile, sendClientZaloMessage } = useAppContext();

  // Nội dung tin nhắn học viên đang soạn
  const [messageText, setMessageText] = useState("");
  // Đang gửi backend -> khóa nút để tránh bấm 2 lần
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Thông báo thành công / lỗi hiển thị ngay trong panel
  const [notice, setNotice] = useState("");
  const [errorText, setErrorText] = useState("");

  // Mỗi lần mở panel thì xóa thông báo cũ của lần trước
  useEffect(() => {
    if (open) {
      setNotice("");
      setErrorText("");
    }
  }, [open]);

  // Panel đóng -> không render gì
  if (!open) return null;

  const latestMessage = clientPortalProfile
    ? clientPortalProfile.lastZaloMessage
    : "";
  const isWaitingForPt = Boolean(
    clientPortalProfile && clientPortalProfile.hasUnreadZalo
  );

  // Gửi tin nhắn: giữ panel mở để học viên thấy trạng thái tiếp nhận mới nhất
  const handleSend = async () => {
    const text = messageText.trim();
    if (!text || isSubmitting) return;

    try {
      setIsSubmitting(true);
      setErrorText("");
      setNotice("");
      await sendClientZaloMessage(text);
      setMessageText("");
      setNotice("Đã đẩy tin nhắn sang CRM của PT thành công");
    } catch (error) {
      setErrorText(
        error.message || "Không gửi được tin nhắn, vui lòng thử lại."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    // Lớp phủ tối + khung trắng bo góc (dạng sheet trên mobile, hộp giữa trên PC)
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end md:items-center justify-center">
      <div className="w-full md:max-w-md bg-white rounded-t-2xl md:rounded-2xl shadow-xl max-h-[90vh] overflow-y-auto">
        {/* Header: tiêu đề + nút đóng */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">
            Nhắn tin tới Zalo OA Phòng Gym
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 h-8 px-3 rounded-lg bg-white border border-slate-300 text-slate-600 text-xs font-bold flex items-center justify-center text-center"
          >
            Đóng
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Ghi chú phạm vi đồ án: giải thích luồng mô phỏng Webhook */}
          <div className="bg-slate-50 border border-blue-200 rounded-xl p-3 text-[11px] leading-relaxed text-slate-600">
            <span className="font-bold text-slate-700">
              Lưu ý Demo ĐATN:{" "}
            </span>
            Thực tế nút này sẽ chuyển hướng trực tiếp sang khung chat Zalo OA
            của phòng gym. Do chưa đăng ký Zalo OA doanh nghiệp, hệ thống cung
            cấp luồng mô phỏng Webhook gửi thẳng tin nhắn sang màn hình quản lý
            của PT.
          </div>

          {/* Trạng thái tin nhắn gần nhất học viên đã gửi */}
          {latestMessage && (
            <div className="border border-slate-200 rounded-xl p-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <p className="text-[11px] font-bold text-slate-600">
                  Tin nhắn gần nhất
                </p>
                <span
                  className={`shrink-0 inline-flex items-center justify-center text-center px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                    isWaitingForPt
                      ? "bg-amber-50 text-amber-700 border-amber-200"
                      : "bg-emerald-50 text-emerald-700 border-emerald-200"
                  }`}
                >
                  {isWaitingForPt ? "Đang chờ PT tiếp nhận" : "PT đã tiếp nhận"}
                </span>
              </div>
              <p className="text-xs text-slate-800 break-words">
                {latestMessage}
              </p>
              {clientPortalProfile && clientPortalProfile.lastZaloTime && (
                <p className="text-[10px] text-slate-400 mt-1">
                  {formatZaloTimeLabel(clientPortalProfile.lastZaloTime)}
                </p>
              )}
            </div>
          )}

          {/* Tin nhắn mẫu: bấm để điền nhanh vào ô soạn tin */}
          <div>
            <p className="text-[11px] font-bold text-slate-600 mb-1.5">
              Tin nhắn mẫu
            </p>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_MESSAGES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setMessageText(sample)}
                  className="px-3 py-1.5 rounded-full bg-white border border-slate-300 text-[11px] font-semibold text-slate-700 flex items-center justify-center text-center"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          {/* Ô soạn tin nhắn tự do */}
          <div>
            <p className="text-[11px] font-bold text-slate-600 mb-1.5">
              Nội dung tin nhắn
            </p>
            <textarea
              value={messageText}
              onChange={(event) => setMessageText(event.target.value)}
              rows={3}
              placeholder="Nhập tin nhắn gửi PT..."
              className="w-full rounded-xl border border-slate-300 bg-white text-slate-900 px-3 py-2 text-xs resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Thông báo gửi thành công */}
          {notice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold rounded-xl p-2.5 text-center">
              {notice}
            </div>
          )}

          {/* Thông báo lỗi khi gửi */}
          {errorText && (
            <p className="text-[11px] text-red-600 font-medium text-center">
              {errorText}
            </p>
          )}

          {/* Nút gửi: khóa khi chưa nhập nội dung hoặc đang gửi */}
          <button
            type="button"
            onClick={handleSend}
            disabled={!messageText.trim() || isSubmitting}
            className={`w-full h-11 rounded-xl text-sm font-bold text-white flex items-center justify-center text-center ${
              !messageText.trim() || isSubmitting
                ? "bg-blue-300"
                : "bg-blue-600 active:bg-blue-700"
            }`}
          >
            {isSubmitting ? "Đang gửi..." : "Gửi tới PT"}
          </button>
        </div>
      </div>
    </div>
  );
}
