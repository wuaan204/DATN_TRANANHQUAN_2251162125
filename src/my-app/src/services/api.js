// ============================================================
// Lớp gọi API duy nhất của frontend (native fetch, không dùng axios)
// Base URL lấy từ biến môi trường VITE_API_URL, mặc định localhost:4000
// Kèm xác thực JWT 2 vai trò PT / CLIENT (Phase 4B)
// ============================================================

// Địa chỉ backend NestJS (đổi trong file .env khi deploy)
export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:4000/api";

// Khóa lưu JWT trong localStorage
const TOKEN_KEY = "pt_crm_token";

// Sự kiện phát ra khi token hết hạn / không hợp lệ để AppContext đăng xuất sạch
export const AUTH_EXPIRED_EVENT = "pt-auth-expired";

// Theo dõi các request mutation đang chạy để scheduler tạm nhường polling,
// tránh poll cũ chen ngang khi mutation đang cập nhật dữ liệu.
let activeMutationCount = 0;
const mutationActivityListeners = new Set();

function notifyMutationActivity() {
  mutationActivityListeners.forEach((listener) => {
    try {
      listener(activeMutationCount);
    } catch (error) {
      // Listener lỗi không được làm hỏng request API
    }
  });
}

export function getActiveMutationCount() {
  return activeMutationCount;
}

export function subscribeMutationActivity(listener) {
  mutationActivityListeners.add(listener);
  return () => mutationActivityListeners.delete(listener);
}

// ----- 3 hàm quản lý token -----
// Đọc token đã lưu (null nếu chưa đăng nhập)
export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch (error) {
    // Trình duyệt chặn localStorage -> coi như chưa đăng nhập
    return null;
  }
}

// Lưu token sau khi đăng nhập thành công
export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch (error) {
    // Trình duyệt chặn localStorage -> bỏ qua
  }
}

// Xóa token khi đăng xuất hoặc khi token hết hạn
export function clearAuthToken() {
  setAuthToken(null);
}

// Gọi 1 API và trả JSON; lỗi 400/404/409 sẽ ném message tiếng Việt từ NestJS
export async function apiRequest(endpoint, options = {}) {
  const method = String(options.method || "GET").toUpperCase();
  const isMutation = method !== "GET" && !endpoint.startsWith("/auth/login");

  if (isMutation) {
    activeMutationCount += 1;
    notifyMutationActivity();
  }

  try {
    return await performApiRequest(endpoint, options);
  } finally {
    if (isMutation) {
      activeMutationCount = Math.max(0, activeMutationCount - 1);
      notifyMutationActivity();
    }
  }
}

async function performApiRequest(endpoint, options = {}) {
  let response;

  // Tự gắn Bearer token cho mọi request sau khi đăng nhập
  const token = getAuthToken();
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    // fetch ném lỗi khi backend tắt / sai địa chỉ / mất mạng
    throw new Error(
      "Không kết nối được backend. Hãy kiểm tra server tại " + API_BASE_URL
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }

  // 401 trên route bảo vệ = token hỏng/hết hạn -> xóa token và báo AppContext
  // (không xử lý ở /auth/login vì đó là sai mật khẩu bình thường)
  if (response.status === 401 && !endpoint.startsWith("/auth/login")) {
    clearAuthToken();
    try {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    } catch (error) {
      // Môi trường không có window -> bỏ qua
    }
  }

  if (!response.ok) {
    // NestJS trả { message: "..." } hoặc mảng message của ValidationPipe
    let message =
      data && data.message
        ? data.message
        : `Lỗi API (${response.status})`;
    if (Array.isArray(message)) message = message.join(", ");
    const error = new Error(message);
    // Giữ status + payload để UI xử lý lỗi nghiệp vụ có cấu trúc (affectedSessions...)
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

// ----- CLIENTS -----
export const fetchClients = () => apiRequest("/clients");
export const fetchClientById = (id) => apiRequest(`/clients/${id}`);
export const createClientApi = (data) =>
  apiRequest("/clients", { method: "POST", body: JSON.stringify(data) });
export const updateClientApi = (id, data) =>
  apiRequest(`/clients/${id}`, { method: "PATCH", body: JSON.stringify(data) });
export const renewClientPackageApi = (id, additionalSessions) =>
  apiRequest(`/clients/${id}/renew`, {
    method: "PATCH",
    body: JSON.stringify({ additionalSessions }),
  });
export const archiveClientApi = (id) =>
  apiRequest(`/clients/${id}`, { method: "DELETE" });
export const simulateZaloWebhookApi = (id, messageText) =>
  apiRequest(`/clients/${id}/zalo-webhook`, {
    method: "POST",
    body: JSON.stringify({ messageText }),
  });
// PT xác nhận đã liên hệ theo đúng zaloRevision đang xem (D12)
export const contactClientZaloApi = (id, zaloRevision) =>
  apiRequest(`/clients/${id}/zalo-contact`, {
    method: "POST",
    body: JSON.stringify({ zaloRevision }),
  });

// ----- SESSIONS -----
export const fetchSessions = () => apiRequest("/sessions");
export const fetchSlotAvailability = (dateLabel) =>
  apiRequest(`/sessions/availability?dateLabel=${encodeURIComponent(dateLabel)}`);
export const createSessionApi = (data) =>
  apiRequest("/sessions", { method: "POST", body: JSON.stringify(data) });

// ----- WORK SCHEDULE (giờ làm T2..CN + ngày/giờ PT chặn) -----
export const fetchWorkScheduleApi = () => apiRequest("/work-schedule");
export const updateWorkScheduleApi = (schedules) =>
  apiRequest("/work-schedule", {
    method: "PUT",
    body: JSON.stringify({ schedules }),
  });
export const createBlockedSlotApi = (payload) =>
  apiRequest("/work-schedule/blocked-slots", {
    method: "POST",
    body: JSON.stringify(payload),
  });
export const deleteBlockedSlotApi = (id) =>
  apiRequest(`/work-schedule/blocked-slots/${id}`, { method: "DELETE" });

export const completeSessionApi = (id) =>
  apiRequest(`/sessions/${id}/complete`, { method: "PATCH" });
export const cancelSessionApi = (id, status) =>
  apiRequest(`/sessions/${id}/cancel`, {
    method: "PATCH",
    body: JSON.stringify(status ? { status } : {}),
  });
export const remindSessionApi = (id) =>
  apiRequest(`/sessions/${id}/remind`, { method: "PATCH" });
export const rescheduleSessionApi = (id, data) =>
  apiRequest(`/sessions/${id}/reschedule`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });

// ----- INBODY -----
export const fetchInBodyRecords = (clientId) =>
  apiRequest(clientId ? `/inbody?clientId=${clientId}` : "/inbody");
export const createInBodyApi = (data) =>
  apiRequest("/inbody", { method: "POST", body: JSON.stringify(data) });
export const updateInBodyApi = (id, data) =>
  apiRequest(`/inbody/${id}`, { method: "PATCH", body: JSON.stringify(data) });
export const deleteInBodyApi = (id) =>
  apiRequest(`/inbody/${id}`, { method: "DELETE" });

// ----- INTERACTIONS -----
export const fetchInteractions = (clientId) =>
  apiRequest(clientId ? `/interactions?clientId=${clientId}` : "/interactions");
export const createInteractionApi = (data) =>
  apiRequest("/interactions", {
    method: "POST",
    body: JSON.stringify(data),
  });
export const toggleInteractionApi = (id) =>
  apiRequest(`/interactions/${id}/toggle`, { method: "PATCH" });
export const deleteInteractionApi = (id) =>
  apiRequest(`/interactions/${id}`, { method: "DELETE" });

// ----- DASHBOARD -----
export const fetchDashboardApi = () => apiRequest("/dashboard");

// ----- AUTH (đăng nhập 2 vai trò PT / CLIENT) -----
export const loginApi = (phone, password) =>
  apiRequest("/auth/login", {
    method: "POST",
    body: JSON.stringify({ phone, password }),
  });
export const fetchMeApi = () => apiRequest("/auth/me");

// ----- CLIENT PORTAL (chỉ dữ liệu của chính học viên đang đăng nhập) -----
export const fetchClientPortalProfileApi = () =>
  apiRequest("/client-portal/profile");
export const fetchClientPortalSessionsApi = () =>
  apiRequest("/client-portal/sessions");
export const fetchClientPortalInBodyApi = () =>
  apiRequest("/client-portal/inbody");
// Học viên gửi tin nhắn Zalo OA giả lập tới PT (đẩy vào CRM)
export const sendClientZaloMessageApi = (messageText) =>
  apiRequest("/client-portal/zalo-message", {
    method: "POST",
    body: JSON.stringify({ messageText }),
  });

// ----- RESCHEDULE REQUESTS (học viên xin đổi lịch, PT duyệt) -----
export const fetchRescheduleRequestsApi = () =>
  apiRequest("/reschedule-requests");
export const createRescheduleRequestApi = (payload) =>
  apiRequest("/reschedule-requests", {
    method: "POST",
    body: JSON.stringify(payload),
  });
export const approveRescheduleRequestApi = (id, ptNote) =>
  apiRequest(`/reschedule-requests/${id}/approve`, {
    method: "PATCH",
    body: JSON.stringify({ ptNote: ptNote || "" }),
  });
export const rejectRescheduleRequestApi = (id, ptNote) =>
  apiRequest(`/reschedule-requests/${id}/reject`, {
    method: "PATCH",
    body: JSON.stringify({ ptNote: ptNote || "" }),
  });
