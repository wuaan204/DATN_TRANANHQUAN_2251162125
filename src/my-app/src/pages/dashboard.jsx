import { Page, Text, Avatar, Button, useNavigate } from "zmp-ui";
import React, { useEffect, useRef, useState } from "react";
import { BackButton } from "../components/icons";
import {
  useAppContext,
  markTabNavigation,
  markForwardNavigation,
} from "../context/AppContext";
import { saveScroll, restoreScroll, resetScroll } from "../utils/scroll";
import {
  extractYmd,
  formatInstantDateVn,
  formatZaloTimeLabel,
  getSessionDateYmd,
  getVietnamTodayYmd,
} from "../utils/dateHelper";
import {
  normalizeSessionStatus,
  SESSION_STATUS,
} from "../utils/sessionStatus";

// Icon SVG cho 4 thẻ thống kê
const SvgUsers = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a4 4 0 00-5-3.87M9 20H4v-2a4 4 0 015-3.87M15 11a4 4 0 10-8 0 4 4 0 008 0zm6-4a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);
const SvgCheckCircle = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);
const SvgCalendar = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
  </svg>
);
const SvgChart = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414A1 1 0 0120 9.414V19a2 2 0 01-2 2z" />
  </svg>
);

// Cấu hình 4 thẻ thống kê; số liệu thật luôn lấy từ backend /api/dashboard
const stats = [
  { label: "Tổng học viên", value: "0", color: "text-blue-600", bg: "bg-blue-50", SvgIcon: SvgUsers },
  { label: "Đang tập", value: "0", color: "text-green-600", bg: "bg-green-50", SvgIcon: SvgCheckCircle },
  { label: "Buổi dạy tuần này", value: "0", color: "text-purple-600", bg: "bg-purple-50", SvgIcon: SvgCalendar },
  { label: "Bản ghi InBody", value: "0", color: "text-orange-600", bg: "bg-orange-50", SvgIcon: SvgChart },
];

// Màu badge trạng thái cho buổi tập hôm nay (trạng thái legacy được chuẩn hóa khi đọc)
function getSessionStatusClass(status) {
  const normalized = normalizeSessionStatus(status);
  if (normalized === SESSION_STATUS.COMPLETED)
    return "bg-green-100 text-green-800 border-green-200";
  if (normalized === SESSION_STATUS.ABSENT)
    return "bg-slate-100 text-slate-600 border-slate-200";
  if (normalized === SESSION_STATUS.CANCELLED)
    return "bg-red-50 text-red-700 border-red-200";
  return "bg-blue-100 text-blue-800 border-blue-200";
}

// Ngày dạng 12/10/2026 theo giờ Việt Nam
function formatDate(dateStr) {
  if (!dateStr) return "--";
  return formatInstantDateVn(dateStr) || "--";
}

// Thẻ 1 chỉ số thống kê
function StatCard({ label, value, SvgIcon, color, bg }) {
  return (
    <div className="bg-white rounded-xl shadow-sm p-4 flex items-center gap-3">
      <div className={`p-3 rounded-lg ${bg} flex items-center justify-center flex-shrink-0`}>
        <span className={color}><SvgIcon /></span>
      </div>
      <div className="min-w-0">
        <Text className="text-sm text-gray-500 leading-tight">{label}</Text>
        <Text.Title size="large" className="font-bold text-gray-900">{value}</Text.Title>
      </div>
    </div>
  );
}

// Lấy chữ cái đầu của họ tên để làm avatar initials
function getInitials(name) {
  const words = String(name || "").trim().split(/\s+/);
  if (words.length === 0) return "KH";
  const first = words[0].charAt(0);
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : "";
  return (first + last).toUpperCase();
}

// Dòng học viên cần theo dõi: avatar initials + thông tin + thao tác nhanh
function InactiveClientCard({ client, onClick, onContactZalo }) {
  // Số điện thoại sạch để mở chat Zalo trực tiếp
  const cleanPhone = String(client.phone || "").replace(/\D/g, "");

  return (
    <div
      className="bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center gap-3 cursor-pointer transition-colors"
      onClick={() => onClick(client)}
    >
      {/* Avatar initials thay cho ảnh mạng, gọn và dễ quét */}
      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
        {getInitials(client.name)}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-slate-800 text-sm truncate">{client.name}</span>
          <span className="text-[11px] text-slate-500">{client.phone}</span>
          <span className="inline-flex items-center justify-center text-center whitespace-nowrap bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-full text-[10px] font-semibold">
            {client.inactiveDays} ngày vắng
          </span>
        </div>
        <p className="text-xs text-slate-500 truncate mt-1">
          {client.lastZaloMessage || "Chưa có tin nhắn Zalo gần đây"}
        </p>
        <p className="text-[10px] text-slate-400 mt-0.5">
          {formatZaloTimeLabel(client.lastZaloTime)}
        </p>
      </div>

      {/* Thao tác nhanh: mở Zalo hoặc xem chi tiết */}
      <div
        className="shrink-0 flex items-center gap-2"
        onClick={(event) => event.stopPropagation()}
      >
        <a
          href={"https://zalo.me/" + cleanPhone}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onContactZalo(client.id, client.phone)}
          className="px-3 py-1.5 rounded-lg bg-blue-600 active:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center text-center no-underline"
        >
          Zalo
        </a>
        <button
          type="button"
          onClick={() => onClick(client)}
          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 text-xs font-semibold flex items-center justify-center text-center"
        >
          Chi tiết
        </button>
      </div>
    </div>
  );
}

// Dòng lịch tập hôm nay: giờ, học viên, nội dung và trạng thái
function TodaySessionRow({ session, onClick }) {
  const [startTime, endTime] = String(session.time || "").split(" - ");

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-300 p-3 flex items-center gap-3 text-left"
    >
      {/* Cột trái: giờ bắt đầu - kết thúc */}
      <div className="flex flex-col items-center justify-center flex-shrink-0 w-16">
        <span className="text-xs font-bold text-slate-800 leading-tight">
          {startTime}
        </span>
        <span className="text-[10px] text-slate-500 leading-tight">
          {endTime || ""}
        </span>
      </div>

      {/* Cột giữa: tên học viên + nội dung tập */}
      <div className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-gray-900 truncate">
          {session.clientName}
        </span>
        <span className="block text-xs text-gray-500 truncate">
          {session.workoutType || session.focus || "Buổi tập"}
        </span>
      </div>

      {/* Cột phải: trạng thái */}
      <span
        className={`shrink-0 inline-flex items-center justify-center text-center whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-bold border ${getSessionStatusClass(
          session.status
        )}`}
      >
        {session.status}
      </span>
    </button>
  );
}

// Trang chi tiết học viên cần theo dõi (route "/dashboard-client")
export function DashboardClientDetail() {
  const navigate = useNavigate();
  const {
    clients,
    selectedInactiveClient: client,
    setSelectedClient,
    contactClientViaZalo,
    confirmClientContact,
  } = useAppContext();

  // Scroll ref riêng biệt cho màn hình này
  const scrollRef = useRef(null);
  // Xác nhận liên hệ theo zaloRevision đang xem
  const [isConfirmingContact, setIsConfirmingContact] = useState(false);
  const [contactError, setContactError] = useState("");

  // Màn hình chi tiết luôn bắt đầu từ đầu trang (scrollTop = 0)
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, []);

  const handleConfirmContact = async () => {
    if (!client || isConfirmingContact) return;
    try {
      setContactError("");
      setIsConfirmingContact(true);
      await confirmClientContact(client.id, client.zaloRevision);
    } catch (error) {
      setContactError(
        error.message || "Không thể xác nhận liên hệ. Vui lòng tải lại dữ liệu."
      );
    } finally {
      setIsConfirmingContact(false);
    }
  };

  // Bấm "Xem hồ sơ đầy đủ": chọn đúng học viên trong Context rồi mở thẳng hồ sơ
  const handleViewFullProfile = () => {
    // Lấy bản ghi đầy đủ từ danh sách chung (so sánh String để tránh lệch kiểu ID)
    const fullClient = clients.find((c) => String(c.id) === String(client.id)) || client;
    setSelectedClient(fullClient);
    // markForwardNavigation() ghi sessionStorage.setItem('nav_direction', 'forward')
    markForwardNavigation();
    navigate("/client-detail");
  };

  // Chưa chọn học viên (ví dụ tải lại trang): hiện nút quay lại
  if (!client) {
    return (
      <Page className="bg-slate-100 p-4">
        <BackButton onClick={() => navigate(-1)} />
      </Page>
    );
  }

  const progress = Math.round((client.packageUsed / client.packageTotal) * 100);
  // Số điện thoại chỉ giữ chữ số để tạo link zalo.me chính xác
  const cleanPhone = String(client.phone || "").replace(/\D/g, "");

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div ref={scrollRef} className="app-page-scroll h-full w-full overflow-y-auto overflow-x-hidden pb-28 bg-slate-100">
      {/* Header — nền trắng đặc, phủ kín vùng tai thỏ để nội dung không lọt lên */}
      <div
        className="sticky top-0 z-30 bg-white border-b border-slate-200 w-full px-3 sm:px-4 md:px-8 pb-3 pr-24"
        style={{ paddingTop: "max(env(safe-area-inset-top, 0px), 36px)" }}
      >
        <div className="flex items-center gap-3">
          <BackButton onClick={() => navigate(-1)} />
          <Avatar size="large" src={client.avatar} alt={client.name} className="flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <Text.Title size="large" className="font-bold text-gray-900 truncate">{client.name}</Text.Title>
            <Text className="text-sm text-gray-500">{client.phone}</Text>
          </div>
          <span className="items-center justify-center text-center whitespace-nowrap bg-red-100 text-red-700 border border-red-200 px-2.5 py-1 rounded-full text-xs font-semibold flex-shrink-0">
            {client.inactiveDays === 0 ? "Hôm nay" : `${client.inactiveDays} ngày`}
          </span>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="p-3 sm:p-4 md:px-8 pb-28 space-y-4">

        {/* 3 Summary Pill Boxes — strict grid-cols-3, never wraps */}
        <div className="grid grid-cols-3 gap-2 w-full">
          <div className="flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 bg-blue-50 text-blue-700 border border-blue-200">
            <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">MỤC TIÊU</span>
            <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{client.goal}</span>
          </div>
          <div className="flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 bg-indigo-50 text-indigo-700 border border-indigo-200">
            <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">GÓI TẬP</span>
            <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">Gói {client.packageTotal} buổi</span>
          </div>
          <div className="flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 bg-red-50 text-red-700 border border-red-200">
            <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">TÌNH TRẠNG</span>
            <span className="text-xs font-bold leading-snug break-words w-full">{client.status}</span>
          </div>
        </div>

        {/* Session Progress Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <Text className="font-semibold text-gray-900 text-sm">Tiến độ gói tập</Text>
            <Text className="font-bold text-gray-900 text-sm">
              {client.packageUsed}/{client.packageTotal} buổi
            </Text>
          </div>
          <div className="h-2.5 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-600 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <Text className="text-xs text-gray-500 mt-1 text-right">{progress}% hoàn thành</Text>
        </div>

        {/* Last Workout & Notes Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          {/* Last workout date */}
          <div className="flex items-start justify-between gap-2">
            <Text className="text-sm font-semibold text-gray-700">Buổi tập cuối</Text>
            <Text className="text-sm font-bold text-gray-900">{formatDate(client.lastWorkoutDate)}</Text>
          </div>

          {/* Divider */}
          <div className="border-t border-slate-100" />

          {/* Client note */}
          <div>
            <Text className="text-xs font-semibold text-gray-500 uppercase mb-1.5 block">Ghi chú học viên</Text>
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-3">
              <Text className="text-xs text-blue-900 leading-relaxed">{client.note || "Chưa có ghi chú."}</Text>
            </div>
          </div>

          {/* Yêu cầu liên hệ Zalo gần nhất */}
          {client.lastZaloMessage && (
            <div>
              <Text className="text-xs font-semibold text-gray-500 uppercase mb-1.5 block">Yêu cầu liên hệ gần nhất</Text>
              <div className={`rounded-xl p-3 border ${client.hasUnreadZalo ? "bg-blue-50 border-blue-300" : "bg-slate-50 border-slate-200"}`}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span
                    className={`inline-flex items-center justify-center text-center whitespace-nowrap px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                      client.hasUnreadZalo
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                  >
                    {client.hasUnreadZalo ? "Đang chờ liên hệ" : "Đã xác nhận liên hệ"}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500">
                    Yêu cầu #{client.zaloRevision ?? 0}
                  </span>
                </div>
                <Text className="text-xs text-blue-900 leading-relaxed">{client.lastZaloMessage}</Text>
                <Text className="text-[11px] text-gray-500 mt-1 block">
                  {formatZaloTimeLabel(client.lastZaloTime)}
                </Text>
              </div>
            </div>
          )}

          {/* Suggested action */}
          <div>
            <Text className="text-xs font-semibold text-gray-500 uppercase mb-1.5 block">Gợi ý hành động</Text>
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
              <Text className="text-xs text-amber-900 leading-relaxed">
                {client.hasUnreadZalo
                  ? "Khách đang chờ trả lời Zalo — mở Zalo phản hồi ngay."
                  : "Nhắn Zalo hỏi thăm tình hình tập luyện và hẹn lịch buổi tiếp theo."}
              </Text>
            </div>
          </div>
        </div>

        {/* Action Buttons: mở Zalo và xác nhận liên hệ là hai hành động độc lập */}
        <div className="flex flex-col gap-2 pt-1">
          {contactError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-lg p-2.5 text-center">
              {contactError}
            </div>
          )}
          {/* Thẻ <a> thật để iOS/Zalo WebView mở link Zalo ngay khi chạm.
              Chỉ mở Zalo, không tự động xác nhận liên hệ */}
          <a
            href={"https://zalo.me/" + cleanPhone}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 active:bg-blue-700 text-white font-semibold text-sm flex items-center justify-center text-center no-underline"
            onClick={() => contactClientViaZalo(client.id, client.phone)}
          >
            Mở Zalo
          </a>
          {client.hasUnreadZalo && (
            <button
              type="button"
              onClick={handleConfirmContact}
              disabled={isConfirmingContact}
              className={`w-full py-2.5 px-4 rounded-xl text-white font-semibold text-sm flex items-center justify-center text-center ${
                isConfirmingContact
                  ? "bg-emerald-300"
                  : "bg-emerald-600 active:bg-emerald-700"
              }`}
            >
              {isConfirmingContact ? "Đang xác nhận..." : "Xác nhận đã liên hệ"}
            </button>
          )}
          <Button variant="secondary" className="inline-flex items-center justify-center text-center w-full" onClick={handleViewFullProfile}>
            Xem hồ sơ đầy đủ
          </Button>
        </div>
      </div>
      </div>
    </Page>
  );
}

// ============================================
// Trang chính: Tổng quan (route "/")
// ============================================
function DashboardPage() {
  const navigate = useNavigate();

  // Lấy danh sách học viên, buổi tập và bộ lọc ưu tiên dùng chung từ Context
  const {
    clients,
    dashboard,
    setSelectedInactiveClient,
    sessions,
    setActiveClientFilter,
    contactClientViaZalo,
    rescheduleRequests,
    logout,
  } = useAppContext();

  // ----- (2) STATE & REF -----
  // Scroll ref riêng biệt cho Dashboard, không ảnh hưởng trang khác
  const scrollRef = useRef(null);

  // Ref trỏ tới khu vực "Học viên cần theo dõi" để nút danh mục cuộn xuống đúng chỗ
  const inactiveSectionRef = useRef(null);

  // Khi vào trang: khôi phục vị trí cuộn đã lưu (nếu có)
  useEffect(() => {
    return restoreScroll("scroll_dashboard", scrollRef);
  }, []);

  // ----- DỮ LIỆU TÍNH TỪ STATE -----

  // Khách đang chờ PT trả lời Zalo -> hiện banner nhắc việc
  const unreadClients = clients.filter((c) => c.hasUnreadZalo === true);

  // Số khách chờ Zalo lấy từ /api/dashboard (fallback tính từ danh sách)
  const unreadCount =
    dashboard && typeof dashboard.unreadZaloCount === "number"
      ? dashboard.unreadZaloCount
      : unreadClients.length;

  // Yêu cầu liên hệ mới nhất theo lastZaloTime từ backend
  const latestContactRequest =
    dashboard && Array.isArray(dashboard.contactRequests)
      ? dashboard.contactRequests[0] || null
      : null;

  // Số yêu cầu đổi lịch đang chờ PT duyệt (lấy từ /api/dashboard)
  const pendingRescheduleCount =
    dashboard && typeof dashboard.pendingRescheduleCount === "number"
      ? dashboard.pendingRescheduleCount
      : rescheduleRequests.filter((request) => request.status === "PENDING")
          .length;

  // 5 học viên "Đang tập" chưa tập lâu nhất (từ 7 ngày) - ưu tiên backend
  const inactiveSource =
    dashboard && Array.isArray(dashboard.inactiveClients)
      ? dashboard.inactiveClients
      : clients
          .filter((c) => c.status === "Đang tập" && c.inactiveDays >= 7)
          .sort((a, b) => b.inactiveDays - a.inactiveDays);
  const inactiveClients = [...inactiveSource].slice(0, 5);

  // Số liệu tổng hợp nhanh cho cột hoạt động bên phải
  const inactiveCount = inactiveSource.length;
  const lowSessionCount = clients.filter((c) => {
    const remaining = c.packageTotal - c.packageUsed;
    return remaining <= 3 && remaining > 0;
  }).length;

  // 4 thẻ thống kê lấy số liệu thật từ /api/dashboard
  const dashboardStats = [
    { ...stats[0], value: String(dashboard ? dashboard.totalClients : clients.length) },
    { ...stats[1], label: "Đang tập", value: String(dashboard ? dashboard.activeClients : 0) },
    { ...stats[2], value: String(dashboard ? dashboard.sessionsThisWeek : 0) },
    { ...stats[3], value: String(dashboard ? dashboard.totalInBodyRecords : 0) },
  ];

  // ----- (3) HANDLERS -----

  // Chuyển sang trang khác: lưu vị trí cuộn trước để khi bấm Back vẫn nằm đúng chỗ cũ
  const goTo = (path) => {
    saveScroll("scroll_dashboard", scrollRef);
    // Vào trang Học viên từ danh mục thì xem toàn bộ danh sách và bắt đầu từ đầu trang
    if (path === "/clients") {
      setActiveClientFilter("all");
      resetScroll("scroll_clients");
    }
    if (path === "/workouts") resetScroll("scroll_workouts");
    if (path === "/progress") resetScroll("scroll_progress");
    markTabNavigation();
    navigate(path);
  };

  // Mở trang Học viên với phễu lọc "Chờ phản hồi Zalo"
  const handleOpenUnreadZalo = () => {
    saveScroll("scroll_dashboard", scrollRef);
    setActiveClientFilter("unread");
    resetScroll("scroll_clients");
    markTabNavigation();
    navigate("/clients");
  };

  // Mở trang Học viên với phễu lọc "Vắng mặt >= 7 ngày"
  const handleOpenInactiveList = () => {
    saveScroll("scroll_dashboard", scrollRef);
    setActiveClientFilter("inactive");
    resetScroll("scroll_clients");
    markTabNavigation();
    navigate("/clients");
  };

  // Bấm vào 1 học viên cần theo dõi: mở trang con với hiệu ứng nhẹ
  const handleOpenDetail = (client) => {
    saveScroll("scroll_dashboard", scrollRef);
    setSelectedInactiveClient(client);
    markForwardNavigation();
    navigate("/dashboard-client");
  };

  // Nút "Học viên cần theo dõi": cuộn xuống đúng khu vực này trong cùng trang
  const handleScrollToInactive = () => {
    if (inactiveSectionRef.current) {
      inactiveSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Lịch tập hôm nay: ưu tiên dữ liệu tổng hợp sẵn từ /api/dashboard
  const todayYmd = getVietnamTodayYmd();
  const todaySessions = (
    dashboard && Array.isArray(dashboard.todaySessions)
      ? dashboard.todaySessions
      : sessions.filter(
          (session) =>
            (getSessionDateYmd(session) || extractYmd(session.date)) ===
              todayYmd &&
            normalizeSessionStatus(session.status) !== SESSION_STATUS.CANCELLED
        )
  )
    .map((session) => ({
      ...session,
      status: normalizeSessionStatus(session.status),
    }))
    .slice()
    .sort((a, b) =>
      String(a.time || "").localeCompare(String(b.time || ""))
    );

  // ----- (4) GIAO DIỆN -----
  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div ref={scrollRef} className="app-page-scroll h-full w-full overflow-y-auto overflow-x-hidden pb-28 bg-slate-100">
      {/* Màn hình Tổng quan chính */}
      <div>
        {/* Header — giữ safe-area để tiêu đề không bị thanh trạng thái che */}
        <div
          className="sticky top-0 z-30 bg-white border-b border-slate-200 w-full px-3 sm:px-4 md:px-8 pb-3 pr-24"
          style={{ paddingTop: "max(env(safe-area-inset-top, 0px), 36px)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0">
              <Text.Title size="xLarge" className="font-bold text-gray-900">Tổng quan</Text.Title>
              <Text className="text-sm text-gray-500">Xin chào! Dưới đây là tình hình học viên hôm nay.</Text>
            </div>

            {/* Nút đăng xuất trên mobile (PC đã có ở chân sidebar) */}
            <button
              type="button"
              onClick={logout}
              className="md:hidden shrink-0 inline-flex items-center justify-center text-center px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 text-xs font-bold"
            >
              Đăng xuất
            </button>
          </div>
        </div>

        {/* Nội dung: PC dùng 4 thẻ ngang + lưới 2 cột, mobile giữ 1 cột */}
        <div className="space-y-6 px-3 sm:px-4 md:px-8 pt-4 md:pt-6 pb-28 md:pb-8">
          {/* (1) 4 thẻ thống kê */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            {dashboardStats.map((stat, index) => (
              <StatCard key={index} {...stat} />
            ))}
          </div>

          {/* (2) Banner nhắc việc: khách đang chờ PT trả lời Zalo */}
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleOpenUnreadZalo}
              className="w-full bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 md:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-center active:bg-blue-100"
            >
              <span className="min-w-0">
                <span className="block text-sm font-bold text-blue-800">
                  {unreadCount} học viên đang chờ PT trả lời Zalo
                </span>
                {latestContactRequest ? (
                  <span className="block text-xs text-blue-700 mt-0.5">
                    Mới nhất: {latestContactRequest.name} · “{latestContactRequest.lastZaloMessage}” ·{" "}
                    {formatZaloTimeLabel(latestContactRequest.lastZaloTime)} · Yêu cầu #{latestContactRequest.zaloRevision}
                  </span>
                ) : (
                  <span className="block text-xs text-blue-700 mt-0.5">
                    Học viên có tin nhắn mới luôn nằm đầu danh sách ưu tiên
                  </span>
                )}
              </span>
              <span className="inline-flex items-center justify-center text-center px-4 py-1.5 rounded-full bg-blue-600 text-white text-xs font-bold shrink-0">
                Mở danh sách chờ phản hồi
              </span>
            </button>
          )}

          {/* (2b) Banner yêu cầu đổi lịch đang chờ PT duyệt */}
          {pendingRescheduleCount > 0 && (
            <button
              type="button"
              onClick={() => goTo("/workouts")}
              className="w-full bg-amber-50 border border-amber-300 rounded-xl p-4 md:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-center active:bg-amber-100"
            >
              <span className="min-w-0">
                <span className="block text-sm font-bold text-amber-800">
                  Có {pendingRescheduleCount} yêu cầu đổi lịch mới từ học viên
                </span>
                <span className="block text-xs text-amber-700 mt-0.5">
                  Duyệt ngay để cập nhật lịch tập và thông báo Zalo
                </span>
              </span>
              <span className="inline-flex items-center justify-center text-center px-4 py-1.5 rounded-full bg-amber-500 text-white text-xs font-bold shrink-0">
                Xem yêu cầu
              </span>
            </button>
          )}

          {/* (3) Danh mục quản lý: đã có trên sidebar PC nên ẩn từ md trở lên */}
          <div className="bg-white rounded-xl shadow-sm p-4 space-y-3 md:hidden">
            <Text.Title size="medium" className="font-bold text-gray-900">Danh mục quản lý</Text.Title>
            <div className="grid grid-cols-2 gap-3">
              {/* Mỗi nút dùng nền pastel; khi nhấn chỉ đậm hơn 1 cấp để chữ luôn rõ */}
              <button
                type="button"
                className="bg-blue-100 hover:bg-blue-100 focus:bg-blue-100 active:bg-blue-200 text-blue-800 focus:text-blue-800 active:text-blue-900 border border-blue-200 font-bold flex flex-col items-center justify-center text-center py-3.5 px-3 rounded-xl shadow-sm text-sm transition-colors duration-150 select-none outline-none"
                style={{ WebkitTapHighlightColor: "transparent" }}
                onClick={() => goTo("/clients")}
              >
                Quản lý học viên
              </button>
              <button
                type="button"
                className="bg-indigo-100 hover:bg-indigo-100 focus:bg-indigo-100 active:bg-indigo-200 text-indigo-800 focus:text-indigo-800 active:text-indigo-900 border border-indigo-200 font-bold flex flex-col items-center justify-center text-center py-3.5 px-3 rounded-xl shadow-sm text-sm transition-colors duration-150 select-none outline-none"
                style={{ WebkitTapHighlightColor: "transparent" }}
                onClick={() => goTo("/workouts")}
              >
                Lịch & Buổi tập
              </button>
              <button
                type="button"
                className="bg-emerald-100 hover:bg-emerald-100 focus:bg-emerald-100 active:bg-emerald-200 text-emerald-800 focus:text-emerald-800 active:text-emerald-900 border border-emerald-200 font-bold flex flex-col items-center justify-center text-center py-3.5 px-3 rounded-xl shadow-sm text-sm transition-colors duration-150 select-none outline-none"
                style={{ WebkitTapHighlightColor: "transparent" }}
                onClick={() => goTo("/progress")}
              >
                Chỉ số InBody
              </button>
              <button
                type="button"
                className="bg-rose-100 hover:bg-rose-100 focus:bg-rose-100 active:bg-rose-200 text-rose-800 focus:text-rose-800 active:text-rose-900 border border-rose-200 font-bold flex flex-col items-center justify-center text-center py-3.5 px-3 rounded-xl shadow-sm text-sm transition-colors duration-150 select-none outline-none"
                style={{ WebkitTapHighlightColor: "transparent" }}
                onClick={handleScrollToInactive}
              >
                Học viên cần theo dõi
              </button>
            </div>
          </div>

          {/* (4) Lưới dashboard PC: học viên cần theo dõi bên trái, hoạt động/lịch tập bên phải */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* Cột trái: danh sách học viên cần chăm sóc */}
            <div className="min-w-0">
              <div ref={inactiveSectionRef} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden h-full">
                <div className="p-4 md:p-5 border-b border-slate-100 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Text.Title size="large" className="font-bold text-gray-900">
                      Học viên cần theo dõi &amp; tương tác
                    </Text.Title>
                    <Text className="text-xs text-gray-500 mt-0.5">{inactiveCount} khách vắng từ 7 ngày</Text>
                  </div>
                  <Button className="inline-flex items-center justify-center text-center flex-shrink-0" variant="text" size="small" onClick={handleOpenInactiveList}>Xem tất cả</Button>
                </div>
                <div className="p-3 md:p-4 space-y-2">
                  {inactiveClients.map((client) => (
                    <InactiveClientCard
                      key={client.id}
                      client={client}
                      onClick={handleOpenDetail}
                      onContactZalo={contactClientViaZalo}
                    />
                  ))}
                  {inactiveClients.length === 0 && (
                    <div className="text-center py-8 text-gray-500">
                      <Text>Không có học viên cần hỏi thăm. Tuyệt vời!</Text>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Cột phải: lịch tập hôm nay + chỉ số nhanh */}
            <div className="min-w-0">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden h-full flex flex-col">
                <div className="p-4 md:p-5 border-b border-slate-100">
                  <Text.Title size="large" className="font-bold text-gray-900">
                    Lịch tập hôm nay
                  </Text.Title>
                  <Text className="text-xs text-gray-500 mt-0.5">
                    {todaySessions.length} buổi trong ngày • {unreadCount} khách chờ Zalo
                  </Text>
                </div>

                <div className="p-3 md:p-4 space-y-4 flex-1">
                  {/* 3 chỉ số nhanh */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 flex flex-col items-center justify-center text-center">
                      <span className="text-lg font-bold text-rose-700">{unreadCount}</span>
                      <span className="text-[10px] font-semibold text-rose-600">Chờ Zalo</span>
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 flex flex-col items-center justify-center text-center">
                      <span className="text-lg font-bold text-amber-700">{inactiveCount}</span>
                      <span className="text-[10px] font-semibold text-amber-600">Vắng &gt;= 7</span>
                    </div>
                    <div className="rounded-xl bg-orange-50 border border-orange-200 p-2.5 flex flex-col items-center justify-center text-center">
                      <span className="text-lg font-bold text-orange-700">{lowSessionCount}</span>
                      <span className="text-[10px] font-semibold text-orange-600">Sắp hết gói</span>
                    </div>
                  </div>

                  {/* Danh sách buổi tập hôm nay */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-bold text-slate-700">Danh sách buổi tập</span>
                      <Button className="inline-flex items-center justify-center text-center" variant="text" size="small" onClick={() => goTo("/workouts")}>Xem lịch tập</Button>
                    </div>
                    <div className="space-y-2">
                      {todaySessions.map((session) => (
                        <TodaySessionRow key={session.id} session={session} onClick={() => goTo("/workouts")} />
                      ))}
                      {todaySessions.length === 0 && (
                        <div className="text-center py-8 text-gray-500">
                          <Text>Hôm nay chưa có buổi tập nào.</Text>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>
    </Page>
  );
}

export default DashboardPage;
