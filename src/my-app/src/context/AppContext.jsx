import React, { createContext, useContext, useEffect, useRef, useState } from "react";
// API của Zalo: đổi màu chữ & icon trên thanh action bar / status bar,
// và openWebview để mở link Zalo trong môi trường Mini App
import { configAppView, openWebview } from "zmp-sdk/apis";
// Toàn bộ hàm gọi backend NestJS được gom trong 1 file service duy nhất
import {
  AUTH_EXPIRED_EVENT,
  archiveClientApi,
  approveRescheduleRequestApi,
  bulkSeedClientsApi,
  cancelSessionApi,
  clearAuthToken,
  completeSessionApi,
  contactClientZaloApi,
  createBlockedSlotApi,
  createClientApi,
  createInBodyApi,
  createInteractionApi,
  createRescheduleRequestApi,
  createSessionApi,
  deleteBlockedSlotApi,
  deleteInBodyApi,
  deleteInteractionApi,
  fetchClientById,
  fetchClientPortalInBodyApi,
  fetchClientPortalProfileApi,
  fetchClientPortalSessionsApi,
  fetchClients,
  fetchDashboardApi,
  fetchInBodyRecords,
  fetchMeApi,
  fetchRescheduleRequestsApi,
  fetchSessions,
  fetchSlotAvailability,
  fetchWorkScheduleApi,
  getAuthToken,
  loginApi,
  rejectRescheduleRequestApi,
  remindSessionApi,
  resetDemoClientsApi,
  rescheduleSessionApi,
  sendClientZaloMessageApi,
  setAuthToken,
  simulateZaloWebhookApi,
  toggleInteractionApi,
  updateClientApi,
  updateInBodyApi,
  updateWorkScheduleApi,
} from "../services/api";

// Danh sách các khung giờ dạy tiêu chuẩn trong ngày của PT
export const STANDARD_TIME_SLOTS = [
  "06:30 - 07:30",
  "07:45 - 08:45",
  "09:00 - 10:00",
  "14:00 - 15:00",
  "16:00 - 17:00",
  "18:00 - 19:00",
  "19:30 - 20:30",
];

// Mốc ngày của dữ liệu mẫu, giữ nguyên để các nhãn "Hôm nay"/"Ngày mai"
// và logic gom nhóm lịch hiện tại hoạt động không đổi
export const today = "2026-10-15";
export const tomorrow = "2026-10-16";

// Đổi "2026-11-20" -> "20/11/2026" để lưu vào dateLabel
export function formatDateInputToDisplay(isoDate) {
  if (!isoDate) return "";
  const parts = String(isoDate).split("-");
  if (parts.length !== 3) return "";
  const [year, month, day] = parts;
  if (!year || !month || !day) return "";
  return `${day}/${month}/${year}`;
}

// Đổi dateLabel ("Hôm nay", "Ngày mai", "20/11/2026") -> "YYYY-MM-DD" cho input date
export function formatDisplayDateToInput(dateLabel) {
  if (!dateLabel) return "";
  if (dateLabel === "Hôm nay") return today;
  if (dateLabel === "Ngày mai") return tomorrow;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateLabel)) return dateLabel;
  if (dateLabel === "Ngày trước") return "";

  const parts = String(dateLabel).split("/");
  if (parts.length !== 3) return "";
  const [day, month, year] = parts;
  if (!day || !month || !year) return "";
  return `${year}-${month}-${day}`;
}

// ----- CÁC HÀM CHUẨN HÓA DỮ LIỆU BACKEND -> ĐÚNG SHAPE MÀ UI ĐANG DÙNG -----

// Đổi "DD/MM/YYYY" -> "YYYY-MM-DD" (dùng khi gửi ngày đo InBody lên backend)
function displayDateToIso(displayDate) {
  const parts = String(displayDate || "").split("/");
  if (parts.length !== 3) return "";
  const [day, month, year] = parts;
  return `${year}-${month}-${day}`;
}

// Đổi Date/ISO string -> "DD/MM/YYYY" để hiển thị trong trang Tiến độ
function isoToDisplayDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()}`;
}

// Lấy message lỗi dễ đọc từ Error của lớp api.js
function toErrorMessage(error) {
  return error && error.message
    ? error.message
    : "Có lỗi xảy ra, vui lòng thử lại.";
}

// Copy tin nhắn xác nhận vào clipboard (không làm hỏng luồng nếu trình duyệt chặn)
function copyToClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  } catch (error) {
    // Trình duyệt chặn clipboard -> bỏ qua
  }
}

// Chuẩn hóa 1 học viên: bổ sung các trường UI cần (avatar, inactiveDays, logs...)
function normalizeClient(client) {
  if (!client) return null;

  return {
    ...client,
    inactiveDays:
      typeof client.inactiveDays === "number" ? client.inactiveDays : 0,
    avatar: client.avatar || `https://i.pravatar.cc/150?u=${client.id}`,
    // Tin Zalo chưa đọc mới nhất được ưu tiên lên đầu danh sách
    unreadTimestamp: client.hasUnreadZalo
      ? new Date(
          client.lastInteractionAt || client.updatedAt || Date.now()
        ).getTime()
      : 0,
    lastWorkoutDate:
      client.lastWorkoutDate ||
      client.createdAt ||
      client.lastInteractionAt ||
      null,
    interactionLogs: Array.isArray(client.interactionLogs)
      ? client.interactionLogs.map(normalizeInteractionLog)
      : [],
    sessions: Array.isArray(client.sessions)
      ? client.sessions.map(normalizeSession)
      : client.sessions,
    inBodyRecords: Array.isArray(client.inBodyRecords)
      ? client.inBodyRecords.map(normalizeInBodyRecord)
      : client.inBodyRecords,
  };
}

// Chuẩn hóa ghi chú tương tác: UI dùng log.date để format ngày
function normalizeInteractionLog(log) {
  return {
    ...log,
    date: log.date || log.createdAt || new Date().toISOString(),
  };
}

// Chuẩn hóa buổi tập: UI cần date (YYYY-MM-DD), focus, sessionNumber, notes
function normalizeSession(session) {
  if (!session) return null;

  // Ưu tiên dateLabel ("Hôm nay"/"Ngày mai"/"DD/MM/YYYY") vì đây là nhãn
  // backend cập nhật khi duyệt đổi lịch; sessionDate có thể còn là ngày cũ.
  const isoDate =
    formatDisplayDateToInput(session.dateLabel) ||
    (session.sessionDate ? String(session.sessionDate).slice(0, 10) : "") ||
    today;

  return {
    ...session,
    date: session.date || isoDate,
    focus: session.workoutType || session.focus || "",
    sessionNumber: session.progressText || session.sessionNumber || "",
    notes: Array.isArray(session.notes)
      ? session.notes
      : session.note
        ? [{ id: `${session.id}-note`, time: "Ghi chú", text: session.note }]
        : [],
  };
}

// Chuẩn hóa bản ghi InBody sang shape của trang Tiến độ.
// Backend chỉ lưu 4 chỉ số lõi; các chỉ số mở rộng (BMR, TBW...) để trống.
function normalizeInBodyRecord(record) {
  const weight = Number(record.weight) || 0;
  const pbf = Number(record.bodyFat) || 0;
  const bmi = Number(record.bmi) || 0;
  const height =
    bmi > 0 && weight > 0
      ? Math.round(Math.sqrt(weight / bmi) * 100)
      : null;

  return {
    ...record,
    date: record.date || isoToDisplayDate(record.measuredAt),
    measuredAt: record.measuredAt,
    weight,
    smm: Number(record.muscleMass) || 0,
    pbf,
    bmi,
    height,
    // Khối lượng mỡ (kg) suy ra từ cân nặng và tỷ lệ mỡ
    bodyFatMass: Math.round((weight * pbf) / 10) / 10,
  };
}

// Ghép clients + toàn bộ bản ghi InBody thành shape progressClients của UI
function buildProgressClients(clients, records) {
  return clients.map((client) => {
    const clientRecords = records
      .filter((record) => String(record.clientId) === String(client.id))
      .map(normalizeInBodyRecord);

    // Chiều cao suy ra từ BMI của lần đo mới nhất; mặc định 170cm nếu chưa có
    const height =
      (clientRecords.find((record) => record.height) || {}).height || 170;

    return {
      id: client.id,
      name: client.name,
      phone: client.phone,
      goal: client.goal,
      height,
      inbodyRecords: clientRecords.map((record) => ({ ...record, height })),
    };
  });
}

// Chỉ giữ các trường backend cho phép cập nhật ở PATCH /clients/:id
const CLIENT_UPDATE_FIELDS = [
  "name",
  "phone",
  "goal",
  "packageTotal",
  "packageUsed",
  "status",
  "note",
];

function pickClientUpdates(updates) {
  const payload = {};
  CLIENT_UPDATE_FIELDS.forEach((field) => {
    if (updates[field] !== undefined) payload[field] = updates[field];
  });
  return payload;
}

// ----- ĐIỀU HƯỚNG: ĐÁNH DẤU HƯỚNG CHUYỂN TRANG -----
// Tab chính: gắn class "nav-instant" để CSS tắt hoàn toàn animation.
let navInstantTimer = null;

export function markTabNavigation() {
  try {
    sessionStorage.setItem("nav_direction", "tab");
  } catch (error) {
    // Trình duyệt chặn storage -> bỏ qua
  }
  document.documentElement.classList.add("nav-instant");
  if (navInstantTimer) clearTimeout(navInstantTimer);
  navInstantTimer = setTimeout(() => {
    document.documentElement.classList.remove("nav-instant");
    navInstantTimer = null;
  }, 450);
}

// Trang con (chi tiết / form): dùng fade + trượt nhẹ 150ms
export function markForwardNavigation() {
  try {
    sessionStorage.setItem("nav_direction", "forward");
  } catch (error) {
    // Trình duyệt chặn storage -> bỏ qua
  }
  document.documentElement.classList.remove("nav-instant");
  if (navInstantTimer) {
    clearTimeout(navInstantTimer);
    navInstantTimer = null;
  }
}

// Quay lại: AnimationRoutes tự nhận NavigationType.Pop để trượt ngược
export function markBackNavigation() {
  try {
    sessionStorage.setItem("nav_direction", "back");
  } catch (error) {
    // Trình duyệt chặn storage -> bỏ qua
  }
  document.documentElement.classList.remove("nav-instant");
  if (navInstantTimer) {
    clearTimeout(navInstantTimer);
    navInstantTimer = null;
  }
}

// ============================================
// CONTEXT: state dùng chung giữa các trang (route)
// ============================================
const AppContext = createContext(null);

// Component bọc toàn app: giữ state lấy từ backend và các hàm xử lý
export function AppProvider({ children }) {
  // ----- STATE CHÍNH LẤY TỪ BACKEND -----
  const [clients, setClients] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [inBodyRecords, setInBodyRecords] = useState([]);
  const [dashboard, setDashboard] = useState(null);

  // ----- STATE XÁC THỰC 2 VAI TRÒ (PT = quản trị, CLIENT = học viên) -----
  // currentUser = null nghĩa là chưa đăng nhập -> hiện màn hình Login
  const [currentUser, setCurrentUser] = useState(null);
  // true khi đang kiểm tra token đã lưu bằng GET /auth/me lúc mở app
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  // ----- STATE RIÊNG CỦA TỪNG VAI TRÒ -----
  // Danh sách yêu cầu đổi lịch (PT thấy tất cả, CLIENT chỉ thấy của mình)
  const [rescheduleRequests, setRescheduleRequests] = useState([]);
  // Hồ sơ + tiến độ gói tập của học viên đang đăng nhập
  const [clientPortalProfile, setClientPortalProfile] = useState(null);
  // Buổi tập / chỉ số InBody của riêng học viên đang đăng nhập
  const [clientPortalSessions, setClientPortalSessions] = useState([]);
  const [clientPortalInBody, setClientPortalInBody] = useState([]);

  // Đếm phiên đăng nhập: response cũ về muộn sẽ bị bỏ qua để không lộ dữ liệu
  const authVersionRef = useRef(0);

  // Cache 7 khung giờ của Hôm nay / Ngày mai lấy từ /sessions/availability
  const [slotCache, setSlotCache] = useState({});

  // Giờ làm việc 7 ngày (T2..CN) + các ngày/khung giờ PT chặn
  const [workSchedules, setWorkSchedules] = useState([]);
  const [blockedSlots, setBlockedSlots] = useState([]);

  // Trạng thái tải dữ liệu & lỗi API toàn cục (hiện banner đỏ)
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState("");

  // ----- STATE ĐIỀU HƯỚNG / CHỌN -----
  const [selectedClient, setSelectedClientState] = useState(null);
  const [selectedInactiveClient, setSelectedInactiveClient] = useState(null);
  const [activeClientFilter, setActiveClientFilter] = useState("all");
  const [selectedSession, setSelectedSession] = useState(null);
  const [prefillWorkoutSlot, setPrefillWorkoutSlot] = useState({
    dateLabel: "Hôm nay",
    time: "06:30 - 07:30",
  });
  const [selectedProgressClientId, setSelectedProgressClientId] =
    useState(null);

  // Ghép clients + inBodyRecords thành dữ liệu cho trang Tiến độ
  const progressClients = buildProgressClients(clients, inBodyRecords);

  // ----- STATUS BAR: LUÔN CHỮ & ICON MÀU ĐEN -----
  // Chạy 1 lần khi app khởi động. Nhờ vậy dù điện thoại bật Dark Mode (icon trắng)
  // thì Zalo vẫn vẽ lại giờ, sóng Wi-Fi, pin màu đen trên header trắng của app.
  useEffect(() => {
    try {
      configAppView({ headerTextColor: "black", statusBarType: "transparent" }).catch(() => {});
    } catch (error) {
      // Trình duyệt không có API của Zalo -> bỏ qua
    }
  }, []);

  // ----- Xóa sạch state khi đăng xuất / đổi tài khoản -----
  // Đổi vai trò trên cùng thiết bị phải không lộ dữ liệu cũ (yêu cầu bảo mật).
  function resetAllData() {
    setClients([]);
    setSessions([]);
    setInBodyRecords([]);
    setDashboard(null);
    setSlotCache({});
    setWorkSchedules([]);
    setBlockedSlots([]);
    setRescheduleRequests([]);
    setClientPortalProfile(null);
    setClientPortalSessions([]);
    setClientPortalInBody([]);
    setSelectedClientState(null);
    setSelectedInactiveClient(null);
    setSelectedSession(null);
    setSelectedProgressClientId(null);
    setPrefillWorkoutSlot({ dateLabel: "Hôm nay", time: "06:30 - 07:30" });
    setApiError("");
    setIsLoading(false);
  }

  // ----- ĐĂNG NHẬP: lưu token rồi chỉ tải dữ liệu đúng vai trò -----
  async function login(phone, password) {
    setApiError("");
    const result = await loginApi(phone, password);
    const user = result.user;

    // Từ bước này api.js tự gắn Authorization: Bearer <token>
    setAuthToken(result.accessToken);
    authVersionRef.current += 1;
    setCurrentUser(user);
    setIsAuthChecking(false);

    await refreshAllData(user);
    return user;
  }

  // ----- ĐĂNG XUẤT: xóa token + reset toàn bộ state trong bộ nhớ -----
  function logout() {
    clearAuthToken();
    authVersionRef.current += 1;
    setCurrentUser(null);
    setIsAuthChecking(false);
    resetAllData();
  }

  // ----- Helper: lưu cấu hình giờ làm + ngày chặn vào state dùng chung -----
  function storeWorkScheduleData(data) {
    setWorkSchedules(
      data && Array.isArray(data.schedules) ? data.schedules : []
    );
    setBlockedSlots(
      data && Array.isArray(data.blockedSlots) ? data.blockedSlots : []
    );
  }

  // Tải lại riêng lịch làm việc (sau khi lưu giờ hoặc chặn/mở khung giờ)
  async function refreshWorkScheduleData() {
    const data = await fetchWorkScheduleApi();
    storeWorkScheduleData(data);
    return data;
  }

  // Làm mới cache ca trống Hôm nay / Ngày mai để các màn hình cũ đồng bộ ngay
  async function refreshAvailabilityCache() {
    const [todaySlots, tomorrowSlots] = await Promise.all([
      fetchSlotAvailability("Hôm nay"),
      fetchSlotAvailability("Ngày mai"),
    ]);
    setSlotCache({
      "Hôm nay": todaySlots,
      "Ngày mai": tomorrowSlots,
    });
  }

  // Tải dữ liệu theo vai trò:
  // - PT: toàn bộ dữ liệu quản trị
  // - CLIENT: chỉ 4 endpoint của khu vực học viên
  //   (tuyệt đối không gọi /clients, /dashboard, /inbody toàn hệ thống)
  async function refreshAllData(userObj = currentUser) {
    // Chưa đăng nhập -> không gọi API bảo vệ nào
    if (!userObj) {
      setIsLoading(false);
      return;
    }

    const requestVersion = authVersionRef.current;
    setIsLoading(true);

    try {
      if (userObj.role === "CLIENT") {
        const [profile, portalSessions, inbody, requests, workScheduleData] =
          await Promise.all([
            fetchClientPortalProfileApi(),
            fetchClientPortalSessionsApi(),
            fetchClientPortalInBodyApi(),
            fetchRescheduleRequestsApi(),
            fetchWorkScheduleApi(),
          ]);

        // Response của phiên đăng nhập cũ -> bỏ qua hoàn toàn
        if (requestVersion !== authVersionRef.current) return;

        setClientPortalProfile(profile || null);
        setClientPortalSessions(
          portalSessions && Array.isArray(portalSessions.sessions)
            ? portalSessions.sessions
            : []
        );
        setClientPortalInBody(Array.isArray(inbody) ? inbody : []);
        setRescheduleRequests(Array.isArray(requests) ? requests : []);
        storeWorkScheduleData(workScheduleData);
        setApiError("");
        return;
      }

      // ----- Vai trò PT -----
      const [
        clientList,
        sessionList,
        recordList,
        dashboardData,
        requestList,
        todaySlots,
        tomorrowSlots,
        workScheduleData,
      ] = await Promise.all([
        fetchClients(),
        fetchSessions(),
        fetchInBodyRecords(),
        fetchDashboardApi(),
        fetchRescheduleRequestsApi(),
        fetchSlotAvailability("Hôm nay"),
        fetchSlotAvailability("Ngày mai"),
        fetchWorkScheduleApi(),
      ]);

      if (requestVersion !== authVersionRef.current) return;

      const normalizedClients = (clientList || []).map(normalizeClient);
      const normalizedSessions = (sessionList || []).map(normalizeSession);

      setClients(normalizedClients);
      setSessions(normalizedSessions);
      setInBodyRecords(recordList || []);
      setDashboard(dashboardData || null);
      setRescheduleRequests(Array.isArray(requestList) ? requestList : []);
      setSlotCache({
        "Hôm nay": todaySlots,
        "Ngày mai": tomorrowSlots,
      });
      storeWorkScheduleData(workScheduleData);

      // Giữ học viên đang xem ở trang Tiến độ; nếu bị xóa thì chọn người đầu tiên
      setSelectedProgressClientId((current) => {
        if (
          current &&
          normalizedClients.some((c) => String(c.id) === String(current))
        ) {
          return current;
        }
        return normalizedClients[0] ? normalizedClients[0].id : null;
      });

      // Đồng bộ học viên đang mở chi tiết nhưng giữ lại lịch sử đã tải
      setSelectedClientState((current) => {
        if (!current) return current;
        const fresh = normalizedClients.find(
          (c) => String(c.id) === String(current.id)
        );
        if (!fresh) return null;
        return {
          ...fresh,
          interactionLogs:
            current.interactionLogs || fresh.interactionLogs || [],
          sessions: current.sessions || fresh.sessions || [],
          inBodyRecords: current.inBodyRecords || fresh.inBodyRecords || [],
        };
      });

      // Đồng bộ học viên "cần theo dõi" đang mở ở Dashboard
      setSelectedInactiveClient((current) => {
        if (!current) return current;
        return (
          normalizedClients.find(
            (c) => String(c.id) === String(current.id)
          ) || null
        );
      });

      // Đồng bộ buổi tập đang mở chi tiết
      setSelectedSession((current) => {
        if (!current) return current;
        return (
          normalizedSessions.find(
            (s) => String(s.id) === String(current.id)
          ) || current
        );
      });

      setApiError("");
    } catch (error) {
      // Backend tắt / Neon chưa thức -> hiện banner lỗi thân thiện
      if (requestVersion === authVersionRef.current) {
        setApiError(toErrorMessage(error));
      }
    } finally {
      if (requestVersion === authVersionRef.current) {
        setIsLoading(false);
      }
    }
  }

  // Kiểm tra token đã lưu ngay khi mở app (tự đăng nhập lại nếu còn hạn)
  useEffect(() => {
    let cancelled = false;

    async function bootstrapAuth() {
      const token = getAuthToken();
      if (!token) {
        setIsAuthChecking(false);
        return;
      }

      try {
        const me = await fetchMeApi();
        if (cancelled) return;

        // /auth/me trả userId (payload JWT) -> chuẩn hóa về shape currentUser
        const user = {
          id: me.userId,
          phone: me.phone,
          name: me.name,
          role: me.role,
          clientId: me.clientId,
        };
        setCurrentUser(user);
        await refreshAllData(user);
      } catch (error) {
        clearAuthToken();
        if (!cancelled) {
          setCurrentUser(null);
          resetAllData();
        }
      } finally {
        if (!cancelled) setIsAuthChecking(false);
      }
    }

    bootstrapAuth();
    return () => {
      cancelled = true;
    };
  }, []);

  // api.js phát sự kiện khi gặp 401 -> tự đăng xuất về màn hình Login
  useEffect(() => {
    function handleAuthExpired() {
      authVersionRef.current += 1;
      setCurrentUser(null);
      setIsAuthChecking(false);
      resetAllData();
    }

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    return () =>
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, []);

  // Tải chi tiết học viên (kèm sessions / inBodyRecords / interactionLogs)
  async function loadClientDetail(clientId) {
    try {
      const detail = normalizeClient(await fetchClientById(clientId));
      if (!detail) return null;

      setSelectedClientState((current) =>
        current && String(current.id) === String(clientId)
          ? detail
          : current
      );
      setClients((previous) =>
        previous.map((client) =>
          String(client.id) === String(clientId)
            ? { ...client, ...detail }
            : client
        )
      );
      return detail;
    } catch (error) {
      setApiError(toErrorMessage(error));
      return null;
    }
  }

  // Chọn học viên để mở chi tiết: set ngay dữ liệu cơ bản rồi tải lịch sử
  const setSelectedClient = (client) => {
    if (!client) {
      setSelectedClientState(null);
      return;
    }
    const normalized = normalizeClient(client);
    setSelectedClientState(normalized);
    loadClientDetail(normalized.id);
  };

  // ----- HANDLERS: HỌC VIÊN -----

  // Thêm học viên mới - lỗi 409 trùng SĐT sẽ được ném về trang để hiện inline
  const addClient = async (newClient) => {
    try {
      setApiError("");
      const created = await createClientApi({
        name: newClient.name,
        phone: newClient.phone,
        goal: newClient.goal || "Giảm mỡ",
        packageTotal: newClient.packageTotal || 24,
        packageUsed: newClient.packageUsed || 0,
        status: newClient.status || "Đang tập",
        note: newClient.note || "",
      });
      await refreshAllData();
      return normalizeClient(created);
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Cập nhật thông tin cơ bản của học viên
  const updateClient = async (id, updates) => {
    try {
      setApiError("");
      const updated = await updateClientApi(id, pickClientUpdates(updates));
      await refreshAllData();
      if (selectedClient && String(selectedClient.id) === String(id)) {
        await loadClientDetail(id);
      }
      return normalizeClient(updated);
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Xóa mềm học viên (backend giữ lại lịch sử tập & InBody)
  const archiveClient = async (id) => {
    try {
      setApiError("");
      const result = await archiveClientApi(id);
      if (selectedClient && String(selectedClient.id) === String(id)) {
        setSelectedClientState(null);
      }
      await refreshAllData();
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Tên cũ dùng trong một số màn hình -> trỏ về xóa mềm
  const deleteClient = archiveClient;

  // Thêm ghi chú tương tác (backend tự cập nhật lastInteractionAt)
  // Hỗ trợ cả addInteractionLog({ clientId, content, nextAction }) và (clientId, log)
  const addInteractionLog = async (clientIdOrPayload, maybeLog) => {
    const payload =
      clientIdOrPayload && typeof clientIdOrPayload === "object"
        ? clientIdOrPayload
        : { clientId: clientIdOrPayload, ...(maybeLog || {}) };

    try {
      setApiError("");
      const created = await createInteractionApi({
        clientId: Number(payload.clientId),
        content: payload.content,
        nextAction: payload.nextAction || "",
      });
      await refreshAllData();
      await loadClientDetail(payload.clientId);
      return normalizeInteractionLog(created);
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Tên cũ mà trang chi tiết đang gọi
  const addNote = addInteractionLog;

  // Đảo trạng thái "đã xử lý" của ghi chú
  const toggleInteractionAction = async (logId) => {
    try {
      setApiError("");
      const updated = await toggleInteractionApi(logId);
      await refreshAllData();
      if (selectedClient) await loadClientDetail(selectedClient.id);
      return updated;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Xóa ghi chú tương tác
  const deleteInteractionLog = async (logId) => {
    try {
      setApiError("");
      const result = await deleteInteractionApi(logId);
      await refreshAllData();
      if (selectedClient) await loadClientDetail(selectedClient.id);
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // ----- HANDLERS: ZALO CRM & DỮ LIỆU LỚN -----

  // Tạo 500 học viên mẫu (backend tự sinh dữ liệu, chống trùng bằng skipDuplicates)
  const generateBulkClients = async () => {
    try {
      setApiError("");
      const result = await bulkSeedClientsApi();
      await refreshAllData();
      setSelectedClientState(null);
      setSelectedInactiveClient(null);
      setActiveClientFilter("all");
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Khôi phục 5 học viên gốc + dữ liệu mẫu
  const resetDefaultClients = async () => {
    try {
      setApiError("");
      const result = await resetDemoClientsApi();
      await refreshAllData();
      setSelectedClientState(null);
      setSelectedInactiveClient(null);
      setActiveClientFilter("all");
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Giả lập webhook Zalo: backend lưu tin nhắn + tạo InteractionLog
  const simulateIncomingZaloWebhook = async (clientId, messageText) => {
    try {
      setApiError("");
      const updated = await simulateZaloWebhookApi(clientId, messageText);
      await refreshAllData();
      if (selectedClient && String(selectedClient.id) === String(clientId)) {
        await loadClientDetail(clientId);
      }
      return normalizeClient(updated);
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Đánh dấu đã liên hệ Zalo + mở link Zalo (nút bấm ở UI là thẻ <a> thật).
  // Hàm này không ném lỗi để không chặn việc mở Universal Link của Zalo.
  const contactClientViaZalo = (clientId, phone) => {
    const target = clients.find(
      (client) => String(client.id) === String(clientId)
    );
    const cleanPhone = String(
      phone || (target ? target.phone : "")
    ).replace(/\D/g, "");

    // Mở Zalo ngay lập tức (giữ nguyên hành vi cũ)
    if (cleanPhone) {
      try {
        openWebview({ url: "https://zalo.me/" + cleanPhone }).catch(() => {});
      } catch (error) {
        // Chạy ngoài Zalo Mini App -> thẻ <a> phía UI vẫn tự mở link
      }
    }

    // Cập nhật backend chạy nền; lỗi chỉ hiện banner, không chặn điều hướng
    contactClientZaloApi(clientId)
      .then(() => refreshAllData())
      .catch((error) => setApiError(toErrorMessage(error)));
  };

  // ----- HANDLERS: BUỔI TẬP -----

  // Thêm buổi tập: kiểm tra trùng khung giờ do backend đảm nhiệm (409)
  const addSession = async (newSessionData) => {
    try {
      setApiError("");

      let dateLabel = newSessionData.dateLabel || "Hôm nay";
      if (!formatDisplayDateToInput(dateLabel)) dateLabel = "Hôm nay";

      const sessionDate =
        newSessionData.date || formatDisplayDateToInput(dateLabel);

      const timeSlot = STANDARD_TIME_SLOTS.includes(newSessionData.time)
        ? newSessionData.time
        : STANDARD_TIME_SLOTS[0];

      const created = await createSessionApi({
        clientId: Number(newSessionData.clientId),
        dateLabel,
        sessionDate: sessionDate || undefined,
        time: timeSlot,
        workoutType: newSessionData.workoutType || "Buổi tập",
        exercises: newSessionData.exercises || [],
        note: newSessionData.note || "",
      });

      await refreshAllData();
      setPrefillWorkoutSlot({ dateLabel, time: timeSlot });
      return normalizeSession(created);
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Điểm danh hoàn thành: backend cộng 1 buổi + có thể chuyển "Hết hạn"
  const completeSession = async (id) => {
    try {
      setApiError("");
      const result = await completeSessionApi(id);

      // Cập nhật ngay state từ response transaction để số buổi + tiến độ đổi tức thì,
      // kể cả khi một request refresh phụ gặp lỗi mạng
      if (result && result.session) {
        const updatedSession = normalizeSession(result.session);

        // Tiến độ mới áp cho mọi buổi chưa hoàn thành còn lại của cùng học viên
        const livePackageText = result.client
          ? `Buổi ${result.client.packageUsed}/${result.client.packageTotal}`
          : updatedSession.progressText;

        // Vá 1 buổi: buổi vừa xong lấy response, buổi sắp tới lấy tiến độ mới
        const applySession = (session) => {
          if (String(session.id) === String(id)) {
            return { ...session, ...updatedSession };
          }
          if (
            result.client &&
            String(session.clientId) === String(result.client.id) &&
            (session.status === "Sắp tới" ||
              session.status === "Cần nhắc lịch")
          ) {
            return { ...session, progressText: livePackageText };
          }
          return session;
        };

        setSessions((previous) => previous.map(applySession));
        setSelectedSession((current) =>
          current ? applySession(current) : current
        );
      }

      if (result && result.client) {
        const updatedClient = result.client;
        // Chỉ vá các trường gói tập, giữ nguyên lịch sử đang mở trên UI
        const applyPackage = (client) =>
          String(client.id) === String(updatedClient.id)
            ? {
                ...client,
                packageUsed: updatedClient.packageUsed,
                packageTotal: updatedClient.packageTotal,
                status: updatedClient.status,
                lastWorkoutDate: updatedClient.lastWorkoutDate,
                lastInteractionAt: updatedClient.lastInteractionAt,
              }
            : client;

        setClients((previous) => previous.map(applyPackage));
        setSelectedClientState((current) =>
          current ? applyPackage(current) : current
        );
        setSelectedInactiveClient((current) =>
          current ? applyPackage(current) : current
        );
      }

      // Refresh cả sessions + clients + dashboard để đồng bộ với PostgreSQL
      await refreshAllData();
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Hủy / vắng mặt: backend trả tự do khung giờ
  const cancelSession = async (id, status = "Đã hủy") => {
    try {
      setApiError("");
      const result = await cancelSessionApi(id, status);
      await refreshAllData();
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Đánh dấu đã nhắc lịch: "Cần nhắc lịch" -> "Sắp tới"
  const remindSession = async (id) => {
    try {
      setApiError("");
      const result = await remindSessionApi(id);
      await refreshAllData();
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Cập nhật cục bộ (dùng cho ghi chú buổi tập - backend chưa có API riêng)
  const updateSession = (id, updates) => {
    setSessions((previous) =>
      previous.map((session) =>
        String(session.id) === String(id)
          ? { ...session, ...updates }
          : session
      )
    );
    setSelectedSession((current) =>
      current && String(current.id) === String(id)
        ? { ...current, ...updates }
        : current
    );
  };

  // Xóa cục bộ 1 buổi tập khỏi danh sách (giữ tương thích UI cũ)
  const deleteSession = (id) => {
    setSessions((previous) =>
      previous.filter((session) => String(session.id) !== String(id))
    );
  };

  // Trạng thái Trống / Đã kín của 7 khung giờ.
  // Ưu tiên cache từ API /sessions/availability, ngày khác thì tính từ sessions.
  const getSlotAvailability = (dateLabel = "Hôm nay") => {
    if (slotCache[dateLabel]) return slotCache[dateLabel];

    const isoDate = formatDisplayDateToInput(dateLabel);

    return STANDARD_TIME_SLOTS.map((slot) => {
      const bookedSession = sessions.find(
        (session) =>
          session.time === slot &&
          session.status !== "Đã hủy" &&
          session.status !== "Vắng mặt" &&
          (session.dateLabel === dateLabel ||
            (isoDate && session.date === isoDate))
      );
      return {
        time: slot,
        dateLabel,
        isAvailable: !bookedSession,
        bookedBy: bookedSession ? bookedSession.clientName : null,
        sessionId: bookedSession ? bookedSession.id : null,
      };
    });
  };

  // Đổi lịch cho 1 học viên: có buổi sắp tới thì PATCH, chưa có thì tạo mới
  const rescheduleClientSession = async (
    clientId,
    newDateLabel,
    newTimeSlot
  ) => {
    try {
      setApiError("");
      const client = clients.find(
        (item) => String(item.id) === String(clientId)
      );
      if (!client) throw new Error("Không tìm thấy học viên");

      const upcomingSession = sessions.find(
        (session) =>
          String(session.clientId) === String(client.id) &&
          session.status !== "Đã hoàn thành" &&
          session.status !== "Đã hủy" &&
          session.status !== "Vắng mặt"
      );

      let confirmationMessage = "";

      if (upcomingSession) {
        const result = await rescheduleSessionApi(upcomingSession.id, {
          dateLabel: newDateLabel,
          time: newTimeSlot,
        });
        confirmationMessage = result.confirmationMessage;
      } else {
        await createSessionApi({
          clientId: Number(client.id),
          dateLabel: newDateLabel,
          sessionDate: formatDisplayDateToInput(newDateLabel) || undefined,
          time: newTimeSlot,
          workoutType: "Buổi tập cá nhân",
          exercises: [],
          note: "",
        });
        confirmationMessage =
          "Chào " +
          client.name +
          ", mình đã kiểm tra lịch trống và đổi buổi tập của bạn sang khung giờ " +
          newTimeSlot +
          " (" +
          newDateLabel +
          ") nhé!";
      }

      copyToClipboard(confirmationMessage);
      await refreshAllData();
      if (selectedClient && String(selectedClient.id) === String(client.id)) {
        await loadClientDetail(client.id);
      }
      return confirmationMessage;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Đổi lịch trực tiếp 1 buổi tập cụ thể (nút "Đổi lịch nhanh" trên thẻ)
  const rescheduleSessionById = async (
    sessionId,
    newDateLabel,
    newTimeSlot
  ) => {
    try {
      setApiError("");
      const result = await rescheduleSessionApi(sessionId, {
        dateLabel: newDateLabel,
        time: newTimeSlot,
      });
      copyToClipboard(result.confirmationMessage);
      await refreshAllData();
      return result.confirmationMessage;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // ----- HANDLERS: BẢN GHI INBODY -----

  // Thêm bản ghi InBody: chỉ gửi 4 chỉ số lõi mà schema Prisma đang lưu
  const addInbodyRecord = async (record) => {
    try {
      setApiError("");
      const clientId = Number(
        record.clientId || selectedProgressClientId
      );
      if (!clientId) throw new Error("Vui lòng chọn học viên trước khi lưu");

      const isoDate = record.date ? displayDateToIso(record.date) : "";

      const created = await createInBodyApi({
        clientId,
        measuredAt: isoDate
          ? new Date(`${isoDate}T12:00:00`).toISOString()
          : undefined,
        weight: Number(record.weight),
        bodyFat: Number(record.pbf),
        muscleMass: Number(record.smm),
        bmi: Number(record.bmi),
        note: record.note || "",
      });

      await refreshAllData();
      if (selectedClient && String(selectedClient.id) === String(clientId)) {
        await loadClientDetail(clientId);
      }
      return created;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Sửa bản ghi InBody (nhập sai số liệu)
  const updateInbodyRecord = async (recordId, updates) => {
    try {
      setApiError("");
      const payload = {};

      if (updates.date) {
        const isoDate = displayDateToIso(updates.date);
        if (isoDate) {
          payload.measuredAt = new Date(
            `${isoDate}T12:00:00`
          ).toISOString();
        }
      }
      if (updates.weight !== undefined) payload.weight = Number(updates.weight);
      if (updates.pbf !== undefined) payload.bodyFat = Number(updates.pbf);
      if (updates.smm !== undefined)
        payload.muscleMass = Number(updates.smm);
      if (updates.bmi !== undefined) payload.bmi = Number(updates.bmi);
      if (updates.note !== undefined) payload.note = updates.note;

      const updated = await updateInBodyApi(recordId, payload);
      await refreshAllData();
      return updated;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Xóa bản ghi InBody nhập nhầm
  const deleteInbodyRecord = async (recordId) => {
    try {
      setApiError("");
      const result = await deleteInBodyApi(recordId);
      await refreshAllData();
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // ----- HANDLERS: YÊU CẦU ĐỔI LỊCH (2 vai trò dùng chung endpoint) -----

  // CLIENT gửi yêu cầu đổi lịch cho buổi tập của chính mình
  const createRescheduleRequest = async (payload) => {
    try {
      setApiError("");
      const created = await createRescheduleRequestApi(payload);
      await refreshAllData();
      return created;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // PT duyệt: backend dời buổi tập + cập nhật Zalo CRM trong 1 transaction
  const approveRescheduleRequest = async (id, ptNote = "") => {
    try {
      setApiError("");
      const result = await approveRescheduleRequestApi(id, ptNote);
      // Tải lại sessions + requests + dashboard để thẻ lịch và bảng ca cập nhật ngay
      await refreshAllData();
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // PT từ chối kèm ghi chú phản hồi cho học viên
  const rejectRescheduleRequest = async (id, ptNote = "") => {
    try {
      setApiError("");
      const result = await rejectRescheduleRequestApi(id, ptNote);
      await refreshAllData();
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // ----- HANDLERS: GIỜ LÀM VIỆC & NGÀY/ GIỜ PT CHẶN -----

  // Lưu 7 ngày giờ làm việc rồi làm mới ca trống để PT/CLIENT thấy ngay
  const saveWorkSchedules = async (schedules) => {
    try {
      setApiError("");
      const updated = await updateWorkScheduleApi(schedules);
      await refreshWorkScheduleData();
      await refreshAvailabilityCache();
      return updated;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Chặn một ngày / một khung giờ rồi làm mới ca trống
  const addBlockedSlot = async (payload) => {
    try {
      setApiError("");
      const created = await createBlockedSlotApi(payload);
      await refreshWorkScheduleData();
      await refreshAvailabilityCache();
      return created;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Mở lại ngày / khung giờ đã chặn
  const removeBlockedSlot = async (id) => {
    try {
      setApiError("");
      const result = await deleteBlockedSlotApi(id);
      await refreshWorkScheduleData();
      await refreshAvailabilityCache();
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // CLIENT gửi tin nhắn Zalo OA giả lập: backend lưu vào CRM của PT,
  // sau đó tải lại dữ liệu để trạng thái "Đang chờ PT" / "PT đã tiếp nhận" đổi ngay
  const sendClientZaloMessage = async (messageText) => {
    try {
      setApiError("");
      const result = await sendClientZaloMessageApi(messageText);
      await refreshAllData(currentUser);
      return result;
    } catch (error) {
      setApiError(toErrorMessage(error));
      throw error;
    }
  };

  // Số học viên đang chờ PT trả lời Zalo
  const unreadZaloCount =
    dashboard && typeof dashboard.unreadZaloCount === "number"
      ? dashboard.unreadZaloCount
      : clients.filter((client) => client.hasUnreadZalo === true).length;

  // Gom toàn bộ state + handler vào một object để chia sẻ qua Context
  const value = {
    // Xác thực & vai trò
    currentUser,
    isAuthChecking,
    login,
    logout,

    clients,
    sessions,
    inBodyRecords,
    dashboard,
    isLoading,
    apiError,
    refreshAllData,

    // Dữ liệu riêng của học viên + luồng duyệt đổi lịch
    rescheduleRequests,
    clientPortalProfile,
    clientPortalSessions,
    clientPortalInBody,
    createRescheduleRequest,
    approveRescheduleRequest,
    rejectRescheduleRequest,
    sendClientZaloMessage,

    workSchedules,
    blockedSlots,
    saveWorkSchedules,
    addBlockedSlot,
    removeBlockedSlot,

    selectedClient,
    setSelectedClient,
    addClient,
    updateClient,
    deleteClient,
    archiveClient,
    addNote,
    addInteractionLog,
    toggleInteractionAction,
    deleteInteractionLog,
    activeClientFilter,
    setActiveClientFilter,
    unreadZaloCount,
    generateBulkClients,
    resetDefaultClients,
    simulateIncomingZaloWebhook,
    contactClientViaZalo,
    selectedInactiveClient,
    setSelectedInactiveClient,

    selectedSession,
    setSelectedSession,
    addSession,
    updateSession,
    deleteSession,
    completeSession,
    cancelSession,
    remindSession,
    getSlotAvailability,
    rescheduleClientSession,
    rescheduleSessionById,
    prefillWorkoutSlot,
    setPrefillWorkoutSlot,

    progressClients,
    selectedProgressClientId,
    setSelectedProgressClientId,
    addInbodyRecord,
    updateInbodyRecord,
    deleteInbodyRecord,
  };

  return (
    <AppContext.Provider value={value}>
      {children}

      {/* Thanh tiến trình mảnh khi đang tải dữ liệu từ backend */}
      {isLoading && (
        <div className="fixed top-0 left-0 right-0 z-50 h-1 bg-blue-500 animate-pulse" />
      )}

      {/* Banner lỗi backend: cố định, không làm thay đổi layout các trang */}
      {apiError && (
        <div
          role="alert"
          className="fixed bottom-24 left-3 right-3 z-50 bg-red-50 border border-red-300 text-red-800 text-xs rounded-xl shadow-lg p-3 flex items-start gap-2"
        >
          <span className="flex-1 leading-snug">{apiError}</span>
          <button
            type="button"
            onClick={() => setApiError("")}
            className="flex-shrink-0 w-6 h-6 rounded-full bg-white border border-red-200 text-red-600 font-bold flex items-center justify-center"
            aria-label="Đóng thông báo lỗi"
          >
            ×
          </button>
        </div>
      )}
    </AppContext.Provider>
  );
}

// Hook ngắn gọn để các trang lấy state dùng chung
export function useAppContext() {
  return useContext(AppContext);
}
