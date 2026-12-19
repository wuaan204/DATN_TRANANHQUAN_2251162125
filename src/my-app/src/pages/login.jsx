import { Page } from "zmp-ui";
import React, { useState } from "react";
import { useAppContext } from "../context/AppContext";
import BrandLogo from "../components/BrandLogo";

// Tài khoản demo dùng cho buổi bảo vệ luận văn (khớp backend/prisma/seed.ts)
const DEMO_PT = { phone: "0900000000", password: "123456" };
// Học viên mẫu đầu tiên: Nguyễn Văn An
const DEMO_CLIENT = { phone: "0901 234 567", password: "123456" };

// ============================================================
// Màn hình Đăng nhập - hiện khi chưa có currentUser
// 2 vai trò dùng chung 1 form: PT (quản trị) và CLIENT (học viên)
// ============================================================
export default function LoginPage() {
  const { login } = useAppContext();

  // Dữ liệu người dùng đang nhập
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  // Lỗi đăng nhập hiện ngay trên form (sai mật khẩu / tài khoản bị khóa)
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Bấm "Đăng nhập": gọi POST /auth/login, lỗi sẽ hiện inline
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!phone.trim() || !password.trim()) {
      setErrorMessage("Vui lòng nhập số điện thoại và mật khẩu.");
      return;
    }

    try {
      setErrorMessage("");
      setIsSubmitting(true);
      await login(phone.trim(), password);
    } catch (error) {
      setErrorMessage(
        error.message || "Không thể đăng nhập. Vui lòng thử lại."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Nút điền nhanh tài khoản mẫu (giúp đổi vai trò khi demo rất nhanh)
  const fillDemoAccount = (account) => {
    setPhone(account.phone);
    setPassword(account.password);
    setErrorMessage("");
  };

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      {/* Vùng cuộn duy nhất: form luôn nằm giữa màn hình trên cả mobile & PC */}
      <div className="app-page-scroll h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100">
        <div
          className="min-h-full w-full flex flex-col items-center justify-center px-4 py-8"
          style={{
            paddingTop: "max(env(safe-area-inset-top, 0px), 32px)",
            paddingBottom: "calc(2rem + env(safe-area-inset-bottom, 0px))",
          }}
        >
          {/* Tiêu đề ứng dụng */}
          <div className="w-full max-w-sm flex flex-col items-center text-center mb-5">
            {/* Logo thương hiệu dùng chung (giống Sidebar Dashboard) */}
            <BrandLogo size="lg" className="mb-3 shadow-md" />
            <h1 className="text-2xl font-bold text-slate-900">PT Manager CRM</h1>
            <p className="text-xs text-slate-500 mt-1">
              Hệ thống quản lý tập luyện dành cho PT &amp; Học viên
            </p>
          </div>

          {/* Thẻ form đăng nhập (Light Mode) */}
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4"
          >
            <div>
              <label className="app-label" htmlFor="login-phone">
                Số điện thoại
              </label>
              <input
                id="login-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0900000000"
                autoComplete="username"
                className="app-input"
              />
            </div>

            <div>
              <label className="app-label" htmlFor="login-password">
                Mật khẩu
              </label>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                autoComplete="current-password"
                className="app-input"
              />
            </div>

            {/* Banner lỗi: sai tài khoản/mật khẩu hoặc tài khoản học viên bị khóa */}
            {errorMessage && (
              <div
                role="alert"
                className="app-alert app-alert--danger"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="app-btn app-btn--primary app-btn--block"
            >
              {isSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
            </button>
          </form>

          {/* Hộp điền nhanh tài khoản mẫu cho buổi bảo vệ */}
          <div className="w-full max-w-sm mt-4 bg-white/70 border border-slate-200 rounded-xl p-3">
            <p className="text-[11px] font-semibold text-slate-500 text-center mb-2">
              Điền nhanh tài khoản demo
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => fillDemoAccount(DEMO_PT)}
                className="app-btn app-btn--soft app-btn--sm flex-1"
              >
                Điền tài khoản PT
              </button>
              <button
                type="button"
                onClick={() => fillDemoAccount(DEMO_CLIENT)}
                className="app-btn app-btn--success-soft app-btn--sm flex-1"
              >
                Điền tài khoản Học viên mẫu
              </button>
            </div>
            <p className="text-[10px] text-slate-400 text-center mt-2">
              PT: 0900000000 · Học viên: 0901 234 567 · Mật khẩu: 123456
            </p>
          </div>
        </div>
      </div>
    </Page>
  );
}
