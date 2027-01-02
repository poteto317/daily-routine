import { createExerciseRecord, createFormValues } from "./workoutFixtures";
import { renderHook } from "@testing-library/react";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { useWorkoutTrackerActions } from "../page/useWorkoutTrackerActions";
import {
  addWorkoutRecord,
  getWorkoutRecordHistory,
  saveWorkoutRecordHistory,
} from "../storage";
import { validateWorkoutRecordForm } from "../workoutRecordFormValidation";

jest.mock("../storage", () => ({
  ...jest.requireActual("../storage"),
  listWorkoutExercises: jest.fn(() => [
    {
      id: "ベンチプレス",
      name: "ベンチプレス",
      label: "strength" as const,
      createdAt: "",
      updatedAt: "",
    },
  ]),
  addWorkoutRecord: jest.fn(),
}));

jest.mock("../workoutRecordFormValidation", () => ({
  validateWorkoutRecordForm: jest.fn(),
}));

const mockAddWorkoutRecord = addWorkoutRecord as jest.MockedFunction<
  typeof addWorkoutRecord
>;
const mockValidate = validateWorkoutRecordForm as jest.MockedFunction<
  typeof validateWorkoutRecordForm
>;

const formValues = createFormValues();

const record = createExerciseRecord();

describe("useWorkoutTrackerActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("handleAddRecord", () => {
    it("バリデーション成功時はaddWorkoutRecord・resetForm・reloadを呼び、直前のエラーをクリアする", () => {
      mockValidate.mockReturnValue({
        valid: true,
        record: {
          label: "strength",
          date: "2026-03-01",
          exerciseName: "ベンチプレス",
          exerciseId: "ベンチプレス",
          weightKg: 60,
          reps: 10,
        },
      });
      const reload = jest.fn();
      const resetForm = jest.fn();
      const setError = jest.fn();

      const { result } = renderHook(() =>
        useWorkoutTrackerActions({ reload, resetForm, setError }),
      );
      result.current.handleAddRecord(formValues);

      expect(mockAddWorkoutRecord).toHaveBeenCalledWith({
        label: "strength",
        date: "2026-03-01",
        exerciseName: "ベンチプレス",
        exerciseId: "ベンチプレス",
        weightKg: 60,
        reps: 10,
      });
      expect(resetForm).toHaveBeenCalledTimes(1);
      expect(reload).toHaveBeenCalledTimes(1);
      expect(setError).toHaveBeenCalledWith(null);
    });

    it("バリデーション失敗時はsetErrorのみ呼び、永続化しない", () => {
      mockValidate.mockReturnValue({ valid: false, error: "エラー" });
      const reload = jest.fn();
      const resetForm = jest.fn();
      const setError = jest.fn();

      const { result } = renderHook(() =>
        useWorkoutTrackerActions({ reload, resetForm, setError }),
      );
      result.current.handleAddRecord(formValues);

      expect(mockAddWorkoutRecord).not.toHaveBeenCalled();
      expect(resetForm).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();
      expect(setError).toHaveBeenCalledWith("エラー");
    });
  });

  describe("handleDeleteRecord", () => {
    it("記録を削除してreloadを呼び、元に戻せる", () => {
      localStorage.clear();
      clearUndoOffer();
      const history = { [record.date]: [record] };
      saveWorkoutRecordHistory(history);
      const reload = jest.fn();

      const { result } = renderHook(() =>
        useWorkoutTrackerActions({
          reload,
          resetForm: jest.fn(),
          setError: jest.fn(),
        }),
      );
      result.current.handleDeleteRecord(record);

      expect(getWorkoutRecordHistory()).toEqual({});
      expect(reload).toHaveBeenCalledTimes(1);

      expect(getUndoOffer()?.undo()).toBe("restored");
      expect(getWorkoutRecordHistory()).toEqual(history);
      expect(reload).toHaveBeenCalledTimes(2);
    });
  });
});
