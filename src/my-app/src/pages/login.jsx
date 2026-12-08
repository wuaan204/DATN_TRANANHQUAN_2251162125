import { Page } from "zmp-ui";
import React, { useState } from "react";
import { useAppContext } from "../context/AppContext";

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
          style={{ paddingTop: "max(env(safe-area-inset-top, 0px), 32px)" }}
        >
          {/* Tiêu đề ứng dụng */}
          <div className="w-full max-w-sm flex flex-col items-center text-center mb-5">
            <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md mb-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-6 h-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4.5 6.75A2.25 2.25 0 016.75 4.5h10.5a2.25 2.25 0 012.25 2.25v10.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 17.25V6.75z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8 9.75h8M8 13.5h5"
                />
              </svg>
            </div>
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
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Số điện thoại
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0900000000"
                autoComplete="username"
                className="w-full h-11 rounded-lg border border-gray-300 bg-white text-gray-900 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Mật khẩu
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                autoComplete="current-password"
                className="w-full h-11 rounded-lg border border-gray-300 bg-white text-gray-900 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Banner lỗi: sai tài khoản/mật khẩu hoặc tài khoản học viên bị khóa */}
            {errorMessage && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-lg p-3 text-center leading-snug"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full h-11 rounded-lg text-sm font-bold flex items-center justify-center text-center text-white ${
                isSubmitting ? "bg-blue-400" : "bg-blue-600 active:bg-blue-700"
              }`}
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
                className="flex-1 px-3 py-2 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold flex items-center justify-center text-center"
              >
                Điền tài khoản PT
              </button>
              <button
                type="button"
                onClick={() => fillDemoAccount(DEMO_CLIENT)}
                className="flex-1 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-center text-center"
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
