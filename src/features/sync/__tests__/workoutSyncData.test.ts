import { workoutSyncFeatures } from "../sync/workoutSyncData";
import type { SyncPayload } from "../sync/types";
import { combineSyncFeatures } from "./combineSyncFeatures";
import {
  getWorkoutExercises,
  getWorkoutRecordHistory,
  saveWorkoutExercises,
  saveWorkoutRecordHistory,
} from "@/features/workout-tracker/storage";
jest.mock("@/features/workout-tracker/storage", () => ({
  getWorkoutExercises: jest.fn(),
  getWorkoutRecordHistory: jest.fn(),
  saveWorkoutExercises: jest.fn(),
  saveWorkoutRecordHistory: jest.fn(),
}));
const workoutSyncFeature = combineSyncFeatures(workoutSyncFeatures);
const local = {
  workoutExercises: [
    {
      id: "one",
      name: "ベンチ",
      label: "strength" as const,
      createdAt: "old",
      updatedAt: "old",
    },
  ],
  workoutRecordHistory: { "2026-10-09": [] },
};
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getWorkoutExercises).mockReturnValue(local.workoutExercises);
  jest
    .mocked(getWorkoutRecordHistory)
    .mockReturnValue(local.workoutRecordHistory);
});
it("種目と記録を収集する", () => {
  expect(workoutSyncFeature.collect()).toEqual(local);
});
it.each([
  {},
  { workoutExercises: undefined, workoutRecordHistory: undefined },
  { workoutExercises: null, workoutRecordHistory: null },
])("欠損とnullはローカルを保持する", (input) => {
  expect(workoutSyncFeature.normalize(input as Partial<SyncPayload>)).toEqual(
    local,
  );
});
it("明示された空はローカルで埋めない", () => {
  expect(
    workoutSyncFeature.normalize({
      workoutExercises: [],
      workoutRecordHistory: {},
    }),
  ).toEqual({ workoutExercises: [], workoutRecordHistory: {} });
  expect(getWorkoutExercises).not.toHaveBeenCalled();
  expect(getWorkoutRecordHistory).not.toHaveBeenCalled();
});
it("片方だけ欠損している場合も独立して補完する", () => {
  expect(
    workoutSyncFeature.normalize({
      workoutExercises: [],
    } as Partial<SyncPayload>),
  ).toEqual({
    ...local,
    workoutExercises: [],
  });
});
it("両方を保存し保存失敗を呼び出し元に伝える", () => {
  workoutSyncFeature.save(
    local as Partial<SyncPayload>,
    local as Partial<SyncPayload>,
  );
  expect(saveWorkoutRecordHistory).toHaveBeenCalledWith(
    local.workoutRecordHistory,
  );
  expect(saveWorkoutExercises).toHaveBeenCalledWith(local.workoutExercises);
  jest.mocked(saveWorkoutExercises).mockImplementation(() => {
    throw new Error("full");
  });
  expect(() =>
    workoutSyncFeature.save(
      local as Partial<SyncPayload>,
      local as Partial<SyncPayload>,
    ),
  ).toThrow("full");
});
it("記録保存の失敗後に種目を保存しない", () => {
  jest.mocked(saveWorkoutRecordHistory).mockImplementation(() => {
    throw new Error("full");
  });
  expect(() =>
    workoutSyncFeature.save(
      local as Partial<SyncPayload>,
      local as Partial<SyncPayload>,
    ),
  ).toThrow("full");
  expect(saveWorkoutExercises).not.toHaveBeenCalled();
});
it("種目だけ・記録だけでも同期データとして扱う", () => {
  expect(
    workoutSyncFeature.hasLocal({
      ...local,
      workoutRecordHistory: {},
    } as unknown as SyncPayload),
  ).toBe(true);
  expect(
    workoutSyncFeature.hasLocal({
      ...local,
      workoutExercises: [],
    } as unknown as SyncPayload),
  ).toBe(true);
  expect(
    workoutSyncFeature.hasLocal({
      workoutRecordHistory: {},
      workoutExercises: [],
    } as unknown as SyncPayload),
  ).toBe(false);
});
