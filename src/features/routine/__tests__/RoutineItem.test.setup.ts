import { type Routine } from "@/types/routine";

jest.mock("@/lib/firebase", () => ({
  getFCMToken: jest.fn(() => Promise.resolve("mock-token")),
}));

jest.mock("@/features/routine/helpers", () => ({
  ...jest.requireActual("@/features/routine/helpers"),
  syncRoutinesToFirebase: jest.fn(() => Promise.resolve(true)),
  getCategoryInfo: jest.fn((routine) => ({
    emoji: "💪",
    label: "健康",
    value: routine.category,
  })),
}));

jest.mock("@/lib/storage/core", () => ({
  toJstTime: jest.fn(() => "12:00"),
  // mockRoutine.daysOfWeekが平日固定のため、テスト実行日に依存させず
  // 2026-08-10（月曜・非祝日）に固定する。実行日が週末や祝日だと「今日」の判定が変わりフレークするため
  toJstCalendarDate: jest.fn(() => new Date(2026, 7, 10)),
  timeToMinutes: jest.fn((time: string) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }),
}));
jest.mock("@/features/settings/storage", () => ({
  // カードは useSwipeActionSetting（SETTINGS_UPDATED_EVENT・DEFAULT_SETTINGS を使う）で設定を
  // 読むので、本物の export を残し、getSettings だけを固定値に差し替える
  ...jest.requireActual("@/features/settings/storage"),
  getSettings: jest.fn(() => ({
    swipeAction: "delete" as const,
    defaultNotificationMinutes: 10,
    defaultDurationMinutes: 30,
  })),
}));

export const mockRoutine: Routine = {
  id: "1",
  title: "テストルーティン",
  startTime: "09:00",
  duration: 30,
  category: "health",
  daysOfWeek: [1, 2, 3, 4, 5],
  isCompleted: false,
  description: "これはテストです",
  notificationMinutes: 10,
  sortOrder: 0,
  createdAt: "2024-01-01",
  updatedAt: "2024-01-01",
};

export const mockOnToggle = jest.fn();
export const mockOnEdit = jest.fn();
export const mockOnDelete = jest.fn();

export const resetRoutineItemMocks = () => {
  jest.clearAllMocks();
};
