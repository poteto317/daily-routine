import type { WeightRecord } from "@/types/routine";
import {
  createDeleteWeightHandler,
  createSaveWeightHandler,
} from "../page/weightMutationActions";

describe("weightMutationActions", () => {
  const savedRecord: WeightRecord = {
    id: "weight-1",
    date: "2024-01-12",
    weight: 69.5,
    notes: "updated",
    createdAt: "2024-01-12T07:00:00.000Z",
    updatedAt: "2024-01-12T07:00:00.000Z",
  };

  afterEach(() => jest.restoreAllMocks());

  it("無効な入力と削除の取り消しでは保存・削除・再読込・フォーム終了を行わない", () => {
    const alert = jest.spyOn(window, "alert").mockImplementation(() => {});
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    const reloadArgs = {
      getTodayWeightRecord: jest.fn(),
      getWeightHistory: jest.fn(),
      setTodayRecord: jest.fn(),
      setWeightInput: jest.fn(),
      setNotesInput: jest.fn(),
      setRecentRecords: jest.fn(),
    };
    const saveWeight = jest.fn();
    const deleteWeight = jest.fn();
    const setShowForm = jest.fn();
    createSaveWeightHandler({
      ...reloadArgs,
      today: savedRecord.date,
      weightInput: "0",
      notesInput: "",
      saveWeight,
      setShowForm,
    })();
    createDeleteWeightHandler({ ...reloadArgs, deleteWeight })(
      savedRecord.date,
    );
    expect(alert).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledTimes(1);
    for (const fn of [
      saveWeight,
      deleteWeight,
      setShowForm,
      ...Object.values(reloadArgs),
    ]) {
      expect(fn).not.toHaveBeenCalled();
    }
  });

  it("save handler が保存・再読込・フォームクローズを行う", () => {
    const saveWeight = jest.fn();
    const setTodayRecord = jest.fn();
    const setWeightInput = jest.fn();
    const setNotesInput = jest.fn();
    const setShowForm = jest.fn();
    const setRecentRecords = jest.fn();

    createSaveWeightHandler({
      today: "2024-01-12",
      weightInput: "69.5",
      notesInput: " updated ",
      saveWeight,
      getTodayWeightRecord: () => savedRecord,
      getWeightHistory: () => ({ [savedRecord.date]: savedRecord }),
      setTodayRecord,
      setWeightInput,
      setNotesInput,
      setShowForm,
      setRecentRecords,
    })();

    expect(saveWeight).toHaveBeenCalledWith("2024-01-12", 69.5, "updated");
    expect(setTodayRecord).toHaveBeenCalledWith(savedRecord);
    expect(setWeightInput).toHaveBeenCalledWith("69.5");
    expect(setNotesInput).toHaveBeenCalledWith("updated");
    expect(setRecentRecords).toHaveBeenCalledWith([savedRecord]);
    expect(setShowForm).toHaveBeenCalledWith(false);
  });

  it("delete handler が確認後に削除・再読込する", () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    const deleteWeight = jest.fn();
    const setTodayRecord = jest.fn();
    const setWeightInput = jest.fn();
    const setNotesInput = jest.fn();
    const setRecentRecords = jest.fn();
    const remainingRecord: WeightRecord = {
      ...savedRecord,
      id: "weight-2",
      date: "2024-01-11",
    };

    createDeleteWeightHandler({
      deleteWeight,
      getTodayWeightRecord: () => null,
      getWeightHistory: () => ({ [remainingRecord.date]: remainingRecord }),
      setTodayRecord,
      setWeightInput,
      setNotesInput,
      setRecentRecords,
    })("2024-01-12");

    expect(deleteWeight).toHaveBeenCalledWith("2024-01-12");
    expect(setTodayRecord).toHaveBeenCalledWith(null);
    expect(setWeightInput).toHaveBeenCalledWith("");
    expect(setNotesInput).toHaveBeenCalledWith("");
    expect(setRecentRecords).toHaveBeenCalledWith([remainingRecord]);
  });
});
