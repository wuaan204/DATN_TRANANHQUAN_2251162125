import { useEffect, useState } from "react";
import {
  AnimationRoutes,
  App,
  Route,
  SnackbarProvider,
  ZMPRouter,
  useLocation,
  useNavigate,
} from "zmp-ui";

import DashboardPage, { DashboardClientDetail } from "../pages/dashboard";
import ClientsPage, { ClientDetailView, ClientAddView } from "../pages/clients";
import WorkoutsPage, { WorkoutDetailView, WorkoutAddView } from "../pages/workouts";
import ProgressPage, { ProgressAddView } from "../pages/progress";
import LoginPage from "../pages/login";
import ClientHomePage from "../pages/client/home";
import ClientSessionsPage from "../pages/client/sessions";
import ClientInbodyPage from "../pages/client/inbody";
import ClientProfilePage from "../pages/client/profile";
import ClientZaloMessagePanel from "./client/zalo-message-panel";
import { useAppContext, markTabNavigation } from "../context/AppContext";
import { resetScroll } from "../utils/scroll";
import DesktopSidebar from "./navigation/desktop-sidebar";
import MobileBottomNav from "./navigation/mobile-bottom-nav";
import BrandLogo from "./BrandLogo";
import { getActiveNavKey } from "./navigation/nav-config";

// Khoá lưu trạng thái thu gọn sidebar (chỉ là UI state, không ảnh hưởng dữ liệu).
const SIDEBAR_COLLAPSED_KEY = "pt_sidebar_collapsed";

function readSidebarCollapsed() {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch (error) {
    return false;
  }
}

// ----- 4 tab chính của khu vực học viên -----
const CLIENT_TABS = [
  { key: "home", path: "/client/home", label: "Tổng quan", icon: "home" },
  { key: "sessions", path: "/client/sessions", label: "Lịch tập", icon: "calendar" },
  { key: "inbody", path: "/client/inbody", label: "InBody", icon: "chart" },
  { key: "profile", path: "/client/profile", label: "Hồ sơ", icon: "user" },
];

// Icon SVG nhỏ cho client portal (không dùng icon thư viện ngoài)
function ClientTabIcon({ name }) {
  if (name === "home") {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 9.5V21h14V9.5" />
      </svg>
    );
  }
  if (name === "chat") {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
      </svg>
    );
  }
  if (name === "chart") {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414A1 1 0 0120 9.414V19a2 2 0 01-2 2z" />
      </svg>
    );
  }
  if (name === "user") {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      </svg>
    );
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  );
}

// Kiểm tra đường dẫn có thuộc khu vực học viên (/client/...) hay không.
// Lưu ý: KHÔNG dùng startsWith("/client") vì sẽ khớp nhầm /client-add, /client-detail của PT.
function isClientPortalPath(pathname) {
  return pathname === "/client" || pathname.startsWith("/client/");
}

// ----- Màn hình chờ khi đang kiểm tra token đã lưu -----
function AuthCheckingScreen() {
  return (
    <div className="flex h-screen w-full items-center justify-center bg-slate-100">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="h-8 w-8 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
        <p className="text-sm text-slate-500">Đang kiểm tra đăng nhập...</p>
      </div>
    </div>
  );
}

// ============================================================
// Khu vực HỌC VIÊN: 4 tab + nút nhắn tin ở giữa
// Sidebar trái trên PC, bottom bar 5 ô trên mobile
// ============================================================
function ClientPortalShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, logout, setActiveRoute } = useAppContext();

  // Báo route hiện tại cho scheduler để chỉ polling nguồn cần thiết
  useEffect(() => {
    setActiveRoute(location.pathname);
  }, [location.pathname, setActiveRoute]);

  // Bật / tắt panel nhắn tin Zalo OA dùng chung cho mọi tab
  const [isZaloPanelOpen, setIsZaloPanelOpen] = useState(false);

  // Xác định tab đang mở từ đường dẫn
  const activeTab = location.pathname.startsWith("/client/sessions")
    ? "sessions"
    : location.pathname.startsWith("/client/inbody")
      ? "inbody"
      : location.pathname.startsWith("/client/profile")
        ? "profile"
        : "home";

  // Nếu đường dẫn không thuộc khu vực học viên -> về tab Tổng quan
  useEffect(() => {
    if (
      location.pathname === "/client" ||
      !isClientPortalPath(location.pathname)
    ) {
      markTabNavigation();
      navigate("/client/home");
    }
  }, [location.pathname]);

  // Chuyển tab (đánh dấu để tắt animation như các tab PT)
  const goToTab = (path) => {
    if (location.pathname === path) return;
    markTabNavigation();
    navigate(path);
  };

  // Mở panel nhắn tin từ nút giữa bottom bar hoặc sidebar PC
  const openZaloMessagePanel = () => {
    setIsZaloPanelOpen(true);
  };

  // 5 ô của bottom bar: 2 tab trái, 1 nút nhắn tin ở giữa, 2 tab phải
  const bottomBarItems = [
    CLIENT_TABS[0],
    CLIENT_TABS[1],
    null,
    CLIENT_TABS[2],
    CLIENT_TABS[3],
  ];

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-100 md:flex-row">
      {/* Sidebar PC (>= 768px) */}
      <aside className="hidden h-full w-[240px] shrink-0 flex-col border-r border-slate-200 bg-white px-4 pb-4 md:flex">
        <div
          className="flex items-center gap-3 pb-3"
          style={{ paddingTop: "max(env(safe-area-inset-top, 0px), 36px)" }}
        >
          {/* Logo thương hiệu dùng chung cho cả khu vực PT và học viên */}
          <BrandLogo size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">PT Manager CRM</p>
            <p className="truncate text-[11px] text-slate-500">Khu vực học viên</p>
          </div>
        </div>

        {/* Thông tin học viên đang đăng nhập */}
        <div className="mt-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
          <p className="truncate text-xs font-bold text-slate-800">
            {currentUser ? currentUser.name : "Học viên"}
          </p>
          <p className="truncate text-[11px] text-slate-500">
            {currentUser ? currentUser.phone : ""}
          </p>
        </div>

        <nav aria-label="Điều hướng học viên" className="mt-4 space-y-1">
          {CLIENT_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => goToTab(tab.path)}
              aria-current={activeTab === tab.key ? "page" : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                activeTab === tab.key
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <ClientTabIcon name={tab.icon} />
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Nút nhắn tin Zalo OA nổi bật trên sidebar PC */}
        <button
          type="button"
          onClick={openZaloMessagePanel}
          className="app-btn app-btn--primary app-btn--sm mt-3 w-full"
        >
          <ClientTabIcon name="chat" />
          Nhắn tin cho PT
        </button>

        <div className="mt-auto pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={logout}
            className="app-btn app-btn--danger-soft app-btn--sm w-full"
          >
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Vùng nội dung: mỗi trang tự có 1 scroll container duy nhất */}
      <main className="h-full w-full min-w-0 flex-1 overflow-hidden bg-slate-100">
        <div className="h-full w-full min-w-0">
          <AnimationRoutes>
            <Route
              path="/client/home"
              element={
                <ClientHomePage
                  onOpenZaloMessage={openZaloMessagePanel}
                  onOpenSessions={() => goToTab("/client/sessions")}
                />
              }
            />
            <Route
              path="/client/sessions"
              element={<ClientSessionsPage onOpenZaloMessage={openZaloMessagePanel} />}
            />
            <Route path="/client/inbody" element={<ClientInbodyPage />} />
            <Route
              path="/client/profile"
              element={<ClientProfilePage onOpenZaloMessage={openZaloMessagePanel} />}
            />
          </AnimationRoutes>
        </div>
      </main>

      {/* Bottom bar mobile: 4 tab + nút nhắn tin tròn nổi ở giữa */}
      <nav
        aria-label="Điều hướng học viên"
        className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 overflow-visible md:hidden pb-[env(safe-area-inset-bottom)]"
      >
        {/* Lưới 5 cột: 2 tab trái, nút giữa, 2 tab phải */}
        <div className="grid grid-cols-5 items-end h-16">
          {bottomBarItems.map((tab) => {
            // Ô giữa: nút tròn xanh nhô lên khỏi bottom bar
            if (!tab) {
              return (
                <div
                  key="zalo-action"
                  className="h-full flex flex-col items-center justify-end pb-1"
                >
                  <button
                    type="button"
                    onClick={openZaloMessagePanel}
                    aria-label="Nhắn tin cho PT"
                    className="-mt-5 w-14 h-14 rounded-full bg-blue-600 text-white shadow-lg ring-4 ring-white flex items-center justify-center mx-auto active:scale-95 transition-transform"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
                    </svg>
                  </button>
                  <span className="text-[11px] font-medium text-blue-600 mt-1 text-center">
                    Nhắn tin
                  </span>
                </div>
              );
            }

            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => goToTab(tab.path)}
                aria-current={active ? "page" : undefined}
                className={`relative h-full flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold text-center ${
                  active ? "text-blue-600" : "text-slate-500"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-0.5 w-6 rounded-full bg-blue-600"
                  />
                )}
                <span
                  className={`flex h-6 w-9 items-center justify-center rounded-md ${
                    active ? "bg-blue-50" : ""
                  }`}
                >
                  <ClientTabIcon name={tab.icon} />
                </span>
                <span className="leading-tight">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Panel nhắn tin Zalo OA dùng chung, mở được từ bất kỳ tab nào */}
      <ClientZaloMessagePanel
        open={isZaloPanelOpen}
        onClose={() => setIsZaloPanelOpen(false)}
      />
    </div>
  );
}

// Khung ứng dụng nằm BÊN TRONG ZMPRouter để dùng được useNavigate / useLocation
function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();

  // Lấy danh sách học viên, bộ lọc hiện tại và số tin Zalo chưa trả lời
  const {
    clients,
    activeClientFilter,
    setActiveClientFilter,
    unreadZaloCount,
    logout,
    setActiveRoute,
  } = useAppContext();

  // Báo route hiện tại cho scheduler để chỉ polling nguồn cần thiết
  useEffect(() => {
    setActiveRoute(location.pathname);
  }, [location.pathname, setActiveRoute]);

  // Trạng thái thu gọn sidebar: đọc đồng bộ ngay lần render đầu để không bị layout shift.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);

  // Nếu PT đăng nhập khi đường dẫn còn thuộc khu vực học viên -> về Dashboard
  useEffect(() => {
    if (isClientPortalPath(location.pathname)) {
      markTabNavigation();
      navigate("/");
    }
  }, [location.pathname]);

  // Số khách vắng lâu và sắp hết gói để hiện pill đếm trên sidebar
  const inactiveClientCount = clients.filter((c) => c.inactiveDays >= 7).length;
  const lowSessionClientCount = clients.filter((c) => {
    const remaining = c.packageTotal - c.packageUsed;
    return remaining <= 3 && remaining > 0;
  }).length;
  const filterCounts = {
    all: clients.length,
    unread: unreadZaloCount,
    inactive: inactiveClientCount,
    lowSession: lowSessionClientCount,
  };

  // Mục đang mở trên desktop / rail / bottom nav
  const activeNavKey = getActiveNavKey(location.pathname, activeClientFilter);
  const activeFilterForKey =
    location.pathname === "/clients" ? activeClientFilter : null;

  // Chuyển tab chính; bấm "Quản lý học viên" thì trả bộ lọc về Tất cả
  const goToPage = (path) => {
    if (path === "/clients") setActiveClientFilter("all");
    if (location.pathname === path) return;

    // Tab chính: đánh dấu để CSS tắt hoàn toàn animation
    markTabNavigation();
    navigate(path);
  };

  // Mở trang Học viên kèm danh mục CRM đã chọn
  const openClientFilter = (filterKey) => {
    setActiveClientFilter(filterKey);
    resetScroll("scroll_clients");
    if (location.pathname !== "/clients") {
      markTabNavigation();
      navigate("/clients");
    }
  };

  // Mở thẳng hộp thư Zalo: chuyển sang danh sách khách đang chờ trả lời
  const openZaloInbox = () => {
    openClientFilter("unread");
  };

  // Thu gọn/mở rộng sidebar và lưu lựa chọn cho lần tải sau.
  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((previous) => {
      const next = !previous;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch (error) {
        // Trình duyệt chặn storage -> vẫn đổi giao diện trong phiên hiện tại
      }
      return next;
    });
  };

  return (
    // Khung responsive: sidebar/rail bên trái trên tablet + PC, nội dung bên phải
    <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-100 md:flex-row">
      <DesktopSidebar
        activeKey={activeNavKey}
        activeFilter={activeFilterForKey}
        filterCounts={filterCounts}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={toggleSidebarCollapsed}
        onNavigate={goToPage}
        onOpenZalo={openZaloInbox}
        onSelectFilter={openClientFilter}
        onLogout={logout}
      />

      {/* Vùng nội dung chính: giữ nguyên scroll container và padding hiện tại */}
      <main className="h-full w-full min-w-0 flex-1 overflow-hidden bg-slate-100">
        <div className="h-full w-full min-w-0">
          <AnimationRoutes>
            {/* Mọi màn hình (kể cả màn chi tiết / form thêm) đều là Route thật
                để AnimationRoutes tạo hiệu ứng trượt giống hệt nhau */}
            <Route path="/" element={<DashboardPage />} />
            <Route path="/dashboard-client" element={<DashboardClientDetail />} />
            <Route path="/clients" element={<ClientsPage />} />
            <Route path="/client-detail" element={<ClientDetailView />} />
            <Route path="/client-add" element={<ClientAddView />} />
            <Route path="/workouts" element={<WorkoutsPage />} />
            <Route path="/workout-detail" element={<WorkoutDetailView />} />
            <Route path="/workout-add" element={<WorkoutAddView />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/progress-add" element={<ProgressAddView />} />
          </AnimationRoutes>
        </div>
      </main>

      <MobileBottomNav
        activeKey={activeNavKey}
        unreadCount={unreadZaloCount}
        onNavigate={goToPage}
        onOpenZalo={openZaloInbox}
      />
    </div>
  );
}

// ============================================================
// Cổng vào: chờ kiểm tra token -> Login (chưa đăng nhập)
//          -> Client Portal (CLIENT) -> PT App (PT)
// ============================================================
function RootShell() {
  const { currentUser, isAuthChecking } = useAppContext();

  if (isAuthChecking) return <AuthCheckingScreen />;
  if (!currentUser) return <LoginPage />;
  if (currentUser.role === "CLIENT") return <ClientPortalShell />;
  return <AppShell />;
}

const Layout = () => {
  // theme="light": luôn khoá giao diện ở chế độ Sáng, không theo Dark Mode của Zalo
  return (
    <App theme="light">
      <SnackbarProvider>
        <ZMPRouter>
          <RootShell />
        </ZMPRouter>
      </SnackbarProvider>
    </App>
  );
};
export default Layout;
