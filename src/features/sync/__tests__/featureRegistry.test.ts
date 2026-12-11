import { USER_DATA_KEYS } from "@/lib/storage/userDataKeys";
import {
  registeredPayloadKeys,
  registeredStorageKeys,
} from "../sync/featureRegistry";
import type { SyncPayload } from "../sync/types";

/**
 * SyncPayload にフィールドを足すと、このオブジェクトの不足でコンパイルが落ちる。
 * 実行時の比較は件数ではなく集合の完全一致。
 */
const SYNC_PAYLOAD_KEYS = {
  routines: true,
  dailyProgress: true,
  dailyHistory: true,
  settings: true,
  pomodoroHistory: true,
  workSessionHistory: true,
  workTemplates: true,
  weightHistory: true,
  workoutRecordHistory: true,
  workoutExercises: true,
  journalHistory: true,
  weeklyLogHistory: true,
  budgetData: true,
  budgetCategories: true,
  budgetIncomeItems: true,
  budgetExpenseItems: true,
  mealHistory: true,
  presets: true,
  todoLists: true,
  todoCategories: true,
} as const satisfies Record<keyof SyncPayload, true>;

const sorted = (keys: readonly string[]): string[] => [...keys].sort();

describe("featureRegistry のキー集合", () => {
  it("payload キーが SyncPayload のキーと完全一致する", () => {
    const actual = registeredPayloadKeys();

    expect(sorted(actual)).toEqual(sorted(Object.keys(SYNC_PAYLOAD_KEYS)));
    expect(new Set(actual).size).toBe(actual.length);
  });

  it("USER_DATA_KEYS から同期用 storageKeys を除くと selected-todo-list-id だけ残る", () => {
    const storageKeys = new Set(registeredStorageKeys());

    expect(USER_DATA_KEYS.filter((key) => !storageKeys.has(key))).toEqual([
      "selected-todo-list-id",
    ]);
    expect(
      [...storageKeys].filter(
        (key) =>
          !USER_DATA_KEYS.includes(key as (typeof USER_DATA_KEYS)[number]),
      ),
    ).toEqual([]);
  });
});
