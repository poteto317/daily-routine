import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { createExerciseRecord, createFormValues } from "./workoutFixtures";
import {
  createAddWorkoutRecordHandler,
  createDeleteWorkoutRecordHandler,
} from "../page/workoutTrackerMutationActions";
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

describe("createAddWorkoutRecordHandler", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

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

    createAddWorkoutRecordHandler({ resetForm, reload, setError })(formValues);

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

    createAddWorkoutRecordHandler({ resetForm, reload, setError })(formValues);

    expect(mockAddWorkoutRecord).not.toHaveBeenCalled();
    expect(resetForm).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(setError).toHaveBeenCalledWith("エラー");
  });
});

describe("createDeleteWorkoutRecordHandler", () => {
  const history = { [record.date]: [record] };

  beforeEach(() => {
    localStorage.clear();
    clearUndoOffer();
    saveWorkoutRecordHistory(history);
  });

  it("記録を削除してreloadを呼び、元に戻せる", () => {
    const reload = jest.fn();

    createDeleteWorkoutRecordHandler({ reload })(record);

    expect(getWorkoutRecordHistory()).toEqual({});
    expect(reload).toHaveBeenCalledTimes(1);
    expect(getUndoOffer()?.message).toBe(
      "「ベンチプレス」の記録を削除しました",
    );

    expect(getUndoOffer()?.undo()).toBe("restored");
    expect(getWorkoutRecordHistory()).toEqual(history);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("保存に失敗したらエラーを出し、reloadも元に戻す提案もしない", () => {
    const setItem = jest
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("full");
      });
    const reload = jest.fn();
    const setError = jest.fn();

    createDeleteWorkoutRecordHandler({ reload, setError })(record);
    setItem.mockRestore();

    expect(setError).toHaveBeenCalledWith(expect.any(String));
    expect(reload).not.toHaveBeenCalled();
    expect(getUndoOffer()).toBeNull();
  });
});
