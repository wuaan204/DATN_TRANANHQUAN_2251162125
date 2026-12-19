import { Page, Text, useNavigate } from "zmp-ui";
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
    return "app-badge app-badge--success";
  if (normalized === SESSION_STATUS.ABSENT)
    return "app-badge app-badge--neutral";
  if (normalized === SESSION_STATUS.CANCELLED)
    return "app-badge app-badge--danger";
  return "app-badge app-badge--info";
}

// Ngày dạng 12/10/2026 theo giờ Việt Nam
function formatDate(dateStr) {
  if (!dateStr) return "--";
  return formatInstantDateVn(dateStr) || "--";
}

function StatCard({ label, value, SvgIcon }) {
  return (
    <div className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 leading-snug">
          {label}
        </span>

        <div className="w-9 h-9 shrink-0 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
          <SvgIcon />
        </div>
      </div>

      <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
        {value}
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
  const cleanPhone = String(client.phone || "").replace(/\D/g, "");

  return (
    <div className="p-4 border-b border-slate-100 last:border-b-0">

      {/* Thông tin học viên */}
      <div className="flex items-start gap-3">

        {/* Avatar */}
        <div className="w-11 h-11 rounded-full bg-blue-100 text-blue-700 font-semibold text-sm flex items-center justify-center shrink-0">
          {getInitials(client.name)}
        </div>

        <div className="flex-1 min-w-0">

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              className="text-sm font-semibold text-slate-900 text-left break-words"
              onClick={() => onClick(client)}
            >
              {client.name}
            </button>

            <span className="inline-flex items-center px-2 py-1 rounded-md bg-amber-50 text-amber-800 text-[11px] font-medium">
              Vắng {client.inactiveDays} ngày
            </span>
          </div>

          <p className="text-xs text-slate-500 mt-1">
            {client.phone}
          </p>

          <p className="text-sm text-slate-600 mt-2 line-clamp-2">
            {client.lastZaloMessage ||
              "Chưa có tin nhắn Zalo gần đây"}
          </p>

          <p className="text-xs text-slate-400 mt-1">
            {formatZaloTimeLabel(client.lastZaloTime)}
          </p>

        </div>
      </div>

      {/* Thao tác nhanh */}
      <div className="flex gap-2 mt-3">

        <a
          href={"https://zalo.me/" + cleanPhone}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onContactZalo(client.id, client.phone)}
          className="app-btn app-btn--primary app-btn--sm flex-1 no-underline"
        >
          Mở Zalo
        </a>

        <button
          type="button"
          onClick={() => onClick(client)}
          className="app-btn app-btn--secondary app-btn--sm flex-1"
        >
          Chi tiết
        </button>

      </div>
    </div>
  );
}

// Dòng lịch tập hôm nay: giờ, học viên, nội dung và trạng thái
function TodaySessionRow({ session, onClick }) {
  const [startTime, endTime] = String(
    session.time || ""
  ).split(" - ");

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-4 text-left border-b border-slate-100 last:border-b-0 hover:bg-slate-50 active:bg-slate-100 transition-colors"
    >

      {/* Thời gian */}
      <div className="w-12 shrink-0">
        <span className="block text-base font-bold text-slate-900 tabular-nums">
          {startTime}
        </span>

        <span className="block text-xs text-slate-500 mt-0.5 tabular-nums">
          {endTime}
        </span>
      </div>

      <div className="w-px h-10 bg-slate-200 shrink-0" />

      {/* Thông tin buổi tập */}
      <div className="flex-1 min-w-0">

        <div className="flex items-center justify-between flex-wrap gap-2">

          <span className="text-sm font-semibold text-slate-900 break-words">
            {session.clientName}
          </span>

          <span className={getSessionStatusClass(session.status)}>
            {session.status}
          </span>

        </div>

        <span className="block mt-1 text-xs text-slate-500 break-words">
          {session.workoutType || session.focus || "Buổi tập"}
        </span>

      </div>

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
      <div ref={scrollRef} className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100">
      {/* Header chuẩn: nút quay lại + tên/SĐT + trạng thái, chừa capsule phải */}
      <div className="app-page-header">
        <div className="app-page-header__row">
          <BackButton onClick={() => navigate(-1)} />
          <div className="flex-1 min-w-0">
            <h1 className="app-page-header__title line-clamp-2">{client.name}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="app-page-header__subtitle">{client.phone}</span>
              <span className="app-badge app-badge--danger">
                {client.inactiveDays === 0 ? "Hôm nay" : `${client.inactiveDays} ngày`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="p-3 sm:p-4 md:px-8 space-y-4">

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
            className="app-btn app-btn--primary app-btn--block no-underline"
            onClick={() => contactClientViaZalo(client.id, client.phone)}
          >
            Mở Zalo
          </a>
          {client.hasUnreadZalo && (
            <button
              type="button"
              onClick={handleConfirmContact}
              disabled={isConfirmingContact}
              className="app-btn app-btn--success app-btn--block"
            >
              {isConfirmingContact ? "Đang xác nhận..." : "Xác nhận đã liên hệ"}
            </button>
          )}
          <button
            type="button"
            className="app-btn app-btn--secondary app-btn--block"
            onClick={handleViewFullProfile}
          >
            Xem hồ sơ đầy đủ
          </button>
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

  // Học viên vắng từ 7 ngày: dùng chung định nghĩa với bộ lọc "Vắng mặt >= 7 ngày"
  // ở trang Học viên để số trên thẻ khớp với danh sách khi bấm vào.
  const inactiveSource =
    clients.length > 0
      ? clients
          .filter((c) => c.inactiveDays >= 7)
          .sort(
            (a, b) =>
              b.inactiveDays - a.inactiveDays || Number(a.id) - Number(b.id)
          )
      : dashboard && Array.isArray(dashboard.inactiveClients)
        ? dashboard.inactiveClients
        : [];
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

  // Mở trang Học viên với phễu lọc "Sắp hết gói"
  const handleOpenLowSessionList = () => {
    saveScroll("scroll_dashboard", scrollRef);
    setActiveClientFilter("lowSession");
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

      <div
        ref={scrollRef}
        className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100"
      >

        {/* Header chuẩn: chừa safe-area trên + capsule phải */}
        <div className="app-page-header">
          <h1 className="app-page-header__title">Tổng quan</h1>
          <p className="app-page-header__subtitle">
            Ngày {todayYmd.split("-").reverse().join("/")}
          </p>
        </div>

        {/* Nội dung chính */}
        <div className="max-w-[1600px] mx-auto flex flex-col gap-5 px-3 sm:px-4 md:px-8 py-5">

          {/* Thống kê: trên desktop, dưới mobile */}
          <section className="order-3 lg:order-1">

            <h2 className="lg:hidden text-lg font-semibold text-slate-900 mb-3">
              Thống kê
            </h2>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {dashboardStats.map((stat, index) => (
                <StatCard key={index} {...stat} />
              ))}
            </div>

          </section>

          {/* Công việc cần xử lý */}
          <section className="order-1 lg:order-2">

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">

              <div className="px-4 py-4 border-b border-slate-100">
                <h2 className="text-lg font-semibold text-slate-900">
                  Cần xử lý
                </h2>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 p-3 md:p-4">

                {/* Chờ liên hệ */}
                <button
                  type="button"
                  onClick={handleOpenUnreadZalo}
                  className={`min-w-0 rounded-xl border p-3 text-left transition-colors ${
                    unreadCount > 0
                      ? "bg-blue-50 border-blue-200 hover:bg-blue-100"
                      : "bg-slate-50 border-slate-100"
                  }`}
                >
                  <span
                    className={`block text-2xl font-bold ${
                      unreadCount > 0
                        ? "text-blue-700"
                        : "text-slate-500"
                    }`}
                  >
                    {unreadCount}
                  </span>

                  <span className="block mt-1 text-xs font-medium text-slate-600">
                    Chờ liên hệ
                  </span>
                </button>

                {/* Yêu cầu đổi lịch */}
                <button
                  type="button"
                  onClick={() => goTo("/workouts")}
                  className={`min-w-0 rounded-xl border p-3 text-left transition-colors ${
                    pendingRescheduleCount > 0
                      ? "bg-amber-50 border-amber-200 hover:bg-amber-100"
                      : "bg-slate-50 border-slate-100"
                  }`}
                >
                  <span
                    className={`block text-2xl font-bold ${
                      pendingRescheduleCount > 0
                        ? "text-amber-800"
                        : "text-slate-500"
                    }`}
                  >
                    {pendingRescheduleCount}
                  </span>

                  <span className="block mt-1 text-xs font-medium text-slate-600">
                    Chờ đổi lịch
                  </span>
                </button>

                {/* Học viên vắng tập */}
                <button
                  type="button"
                  onClick={handleOpenInactiveList}
                  className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <span
                    className={`block text-2xl font-bold ${
                      inactiveCount > 0
                        ? "text-amber-800"
                        : "text-slate-500"
                    }`}
                  >
                    {inactiveCount}
                  </span>

                  <span className="block mt-1 text-xs font-medium text-slate-600">
                    Vắng từ 7 ngày
                  </span>
                </button>

                {/* Học viên sắp hết gói */}
                <button
                  type="button"
                  onClick={handleOpenLowSessionList}
                  className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >

                  <span
                    className={`block text-2xl font-bold ${
                      lowSessionCount > 0
                        ? "text-amber-800"
                        : "text-slate-500"
                    }`}
                  >
                    {lowSessionCount}
                  </span>

                  <span className="block mt-1 text-xs font-medium text-slate-600">
                    Sắp hết gói
                  </span>

                </button>

              </div>

              {/* Yêu cầu liên hệ mới nhất */}
              {unreadCount > 0 && latestContactRequest && (
                <div className="mx-3 md:mx-4 mb-3 md:mb-4 bg-blue-50 border border-blue-100 rounded-xl p-3">

                  <p className="text-xs font-semibold text-blue-700">
                    Yêu cầu liên hệ mới nhất
                  </p>

                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {latestContactRequest.name}
                  </p>

                  <p className="mt-1 text-sm text-slate-600 break-words">
                    {latestContactRequest.lastZaloMessage}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {formatZaloTimeLabel(
                      latestContactRequest.lastZaloTime
                    )}
                    {" · Yêu cầu #"}
                    {latestContactRequest.zaloRevision}
                  </p>

                  <button
                    type="button"
                    onClick={handleOpenUnreadZalo}
                    className="mt-2 text-sm font-semibold text-blue-700 min-h-[44px]"
                  >
                    Xử lý yêu cầu
                  </button>

                </div>
              )}

            </div>

          </section>

          {/* Lịch tập và học viên cần theo dõi */}
          <div className="order-2 lg:order-3 grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">

            {/* Lịch tập hôm nay */}
            <section className="lg:col-span-3 min-w-0 bg-white rounded-2xl border border-slate-200 overflow-hidden">

              <div className="flex items-center justify-between gap-3 px-4 py-4 md:px-5 border-b border-slate-100">

                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Lịch tập hôm nay
                  </h2>

                  <p className="text-xs text-slate-500 mt-1">
                    {todaySessions.length} buổi tập trong ngày
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => goTo("/workouts")}
                  className="shrink-0 min-h-[44px] px-3 text-sm font-semibold text-blue-600"
                >
                  Xem lịch
                </button>

              </div>

              {todaySessions.length > 0 ? (

                <div>
                  {todaySessions.map((session) => (
                    <TodaySessionRow
                      key={session.id}
                      session={session}
                      onClick={() => goTo("/workouts")}
                    />
                  ))}
                </div>

              ) : (

                <div className="px-4 py-12 text-center">

                  <p className="text-sm font-medium text-slate-700">
                    Chưa có buổi tập hôm nay
                  </p>

                  <button
                    type="button"
                    onClick={() => goTo("/workouts")}
                    className="app-btn app-btn--primary app-btn--sm mt-3 px-4"
                  >
                    Xem lịch tập
                  </button>

                </div>

              )}

            </section>

            {/* Học viên cần theo dõi */}
            <section
              ref={inactiveSectionRef}
              className="lg:col-span-2 min-w-0 bg-white border border-slate-200 rounded-2xl overflow-hidden"
            >

              <div className="flex items-center justify-between gap-3 px-4 py-4 md:px-5 border-b border-slate-100">

                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Học viên cần theo dõi
                  </h2>

                  <p className="text-xs text-slate-500 mt-1">
                    {inactiveCount} học viên vắng từ 7 ngày
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleOpenInactiveList}
                  className="shrink-0 min-h-[44px] text-sm font-semibold text-blue-600"
                >
                  Xem tất cả
                </button>

              </div>

              {inactiveClients.length > 0 ? (

                <div>
                  {inactiveClients.map((client) => (
                    <InactiveClientCard
                      key={client.id}
                      client={client}
                      onClick={handleOpenDetail}
                      onContactZalo={contactClientViaZalo}
                    />
                  ))}
                </div>

              ) : (

                <div className="px-4 py-12 text-center">
                  <p className="text-sm text-slate-500">
                    Không có học viên vắng từ 7 ngày.
                  </p>
                </div>

              )}

            </section>

          </div>

          {/* Đăng xuất trên mobile */}
          <div className="order-4 md:hidden">

            <button
              type="button"
              onClick={logout}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Đăng xuất
            </button>

          </div>

        </div>

      </div>

    </Page>
  );
}

export default DashboardPage;