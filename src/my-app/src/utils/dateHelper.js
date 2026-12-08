// ============================================================
// Helper ngày tháng theo lịch thật của thiết bị.
// Mục tiêu: PT và học viên luôn thấy cùng một ngày thật, không bị
// lệch 1 ngày do new Date("YYYY-MM-DD") hiểu theo múi giờ UTC.
// ============================================================

// Tên thứ theo đúng quy ước JS Date.getDay(): 0 = CN, 1 = T2 ... 6 = T7
const DAY_NAMES = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

// Cộng thêm số ngày vào một ngày local (tự xử lý cuối tháng / năm)
function addDays(dateObj, offset) {
  return new Date(
    dateObj.getFullYear(),
    dateObj.getMonth(),
    dateObj.getDate() + offset
  );
}

// Đổi "YYYY-MM-DD" -> Date local. Không dùng new Date("YYYY-MM-DD")
// vì chuỗi ISO đó bị hiểu là UTC và có thể lùi/tiến 1 ngày.
export function parseYMDToLocalDate(ymdString) {
  if (!ymdString) return null;
  const parts = String(ymdString).split("-");
  if (parts.length !== 3) return null;

  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) return null;

  return new Date(year, month - 1, day);
}

// Đổi Date -> "DD/MM/YYYY" để gửi backend / hiển thị
export function formatDateToDDMMYYYY(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return "";
  const day = String(dateObj.getDate()).padStart(2, "0");
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${dateObj.getFullYear()}`;
}

// Đổi Date -> "YYYY-MM-DD" cho input type="date"
export function formatDateToYYYYMMDD(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return "";
  const day = String(dateObj.getDate()).padStart(2, "0");
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  return `${dateObj.getFullYear()}-${month}-${day}`;
}

// Đổi Date -> "CN" / "T2" ... "T7"
export function getVietnameseDayName(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return "";
  return DAY_NAMES[dateObj.getDay()];
}

// Đổi dateLabel ("Hôm nay", "Ngày mai", "DD/MM/YYYY") -> Date local.
// Dùng khi cần đồng bộ ô input, bộ lọc và lưới ca trống.
export function parseDisplayDateToLocalDate(dateLabel) {
  const label = String(dateLabel || "").trim();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (label === "Hôm nay") return today;
  if (label === "Ngày mai") return addDays(today, 1);

  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(label);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);

  // Chặn ngày không có thật như 31/02 hoặc 00/01
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

// Đổi dateLabel -> "YYYY-MM-DD" để đổ vào <input type="date">
export function formatDateLabelToInputValue(dateLabel) {
  return formatDateToYYYYMMDD(parseDisplayDateToLocalDate(dateLabel));
}

// Đổi một Date thật -> dateLabel quen thuộc:
// "Hôm nay" / "Ngày mai" / "DD/MM/YYYY" (dùng khi PT chọn ô lịch)
export function formatDateToDateLabel(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return "";

  const fullDate = formatDateToDDMMYYYY(dateObj);
  const days = getNext7DaysCalendar();
  const matchedDay = days.find((day) => day.fullDate === fullDate);
  return matchedDay ? matchedDay.dateLabel : fullDate;
}

// Tạo 7 ngày thật tiếp theo bắt đầu từ hôm nay.
// dateLabel khớp backend: Hôm nay, Ngày mai, sau đó là DD/MM/YYYY.
export function getNext7DaysCalendar() {
  const now = new Date();
  const baseDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = [];

  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDays(baseDate, offset);
    const fullDate = formatDateToDDMMYYYY(date);
    const dayName = getVietnameseDayName(date);
    // ddmm = "03/12" để hiển thị gọn dưới nhãn thứ
    const ddmm = fullDate.slice(0, 5);

    let dateLabel = fullDate;
    let shortTitle = dayName;
    if (offset === 0) {
      dateLabel = "Hôm nay";
      shortTitle = "Hôm nay";
    } else if (offset === 1) {
      dateLabel = "Ngày mai";
      shortTitle = "Ngày mai";
    }

    days.push({ dateLabel, ddmm, fullDate, dayName, shortTitle });
  }

  return days;
}

// Tạo nhãn dễ đọc cho header, ví dụ:
// "Hôm nay (T5, 03/12/2026)" hoặc "CN, 06/12/2026"
export function resolveDisplayDayInfo(dateLabel) {
  const date = parseDisplayDateToLocalDate(dateLabel);
  if (!date) return dateLabel || "";

  const fullDate = formatDateToDDMMYYYY(date);
  const dayName = getVietnameseDayName(date);

  if (dateLabel === "Hôm nay") return `Hôm nay (${dayName}, ${fullDate})`;
  if (dateLabel === "Ngày mai") return `Ngày mai (${dayName}, ${fullDate})`;
  return `${dayName}, ${fullDate}`;
}
