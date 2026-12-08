// ============================================================
// Cấu hình mặc định 7 ngày làm việc của PT
// T2 - T7: làm việc, bật đủ 7 khung giờ chuẩn
// CN: nghỉ, không bật khung giờ nào
// ============================================================
import { STANDARD_TIME_SLOTS } from '../sessions/sessions.constants';

export type DefaultWorkSchedule = {
  dayOfWeek: number;
  dayLabel: string;
  isWorking: boolean;
  activeSlots: string[];
};

// 7 dòng mặc định, đúng thứ tự hiển thị T2 -> T7 -> CN
export const DEFAULT_WORK_SCHEDULES: DefaultWorkSchedule[] = [
  {
    dayOfWeek: 1,
    dayLabel: 'T2',
    isWorking: true,
    activeSlots: [...STANDARD_TIME_SLOTS],
  },
  {
    dayOfWeek: 2,
    dayLabel: 'T3',
    isWorking: true,
    activeSlots: [...STANDARD_TIME_SLOTS],
  },
  {
    dayOfWeek: 3,
    dayLabel: 'T4',
    isWorking: true,
    activeSlots: [...STANDARD_TIME_SLOTS],
  },
  {
    dayOfWeek: 4,
    dayLabel: 'T5',
    isWorking: true,
    activeSlots: [...STANDARD_TIME_SLOTS],
  },
  {
    dayOfWeek: 5,
    dayLabel: 'T6',
    isWorking: true,
    activeSlots: [...STANDARD_TIME_SLOTS],
  },
  {
    dayOfWeek: 6,
    dayLabel: 'T7',
    isWorking: true,
    activeSlots: [...STANDARD_TIME_SLOTS],
  },
  {
    dayOfWeek: 0,
    dayLabel: 'CN',
    isWorking: false,
    activeSlots: [],
  },
];

// Giá trị "ALL" = PT chặn / nghỉ cả ngày
export const BLOCKED_ALL_DAY = 'ALL';

// Một BlockedSlot chỉ nhận "ALL" hoặc 1 trong 7 khung giờ chuẩn
export const BLOCKED_SLOT_OPTIONS = [BLOCKED_ALL_DAY, ...STANDARD_TIME_SLOTS];
