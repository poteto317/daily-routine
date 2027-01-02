import type { WeightRecord } from "@/types/routine";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import {
  createDeleteWeightHandler,
  createSaveWeightHandler,
} from "../page/weightMutationActions";
import {
  deleteWeightRecord,
  getWeightHistory,
  saveWeightHistory,
} from "../storage";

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

  it("無効な入力では保存・再読込・フォーム終了を行わない", () => {
    const alert = jest.spyOn(window, "alert").mockImplementation(() => {});
    const reloadArgs = {
      getTodayWeightRecord: jest.fn(),
      getWeightHistory: jest.fn(),
      setTodayRecord: jest.fn(),
      setWeightInput: jest.fn(),
      setNotesInput: jest.fn(),
      setRecentRecords: jest.fn(),
    };
    const saveWeight = jest.fn();
    const setShowForm = jest.fn();
    createSaveWeightHandler({
      ...reloadArgs,
      today: savedRecord.date,
      weightInput: "0",
      notesInput: "",
      saveWeight,
      setShowForm,
    })();
    expect(alert).toHaveBeenCalledTimes(1);
    for (const fn of [saveWeight, setShowForm, ...Object.values(reloadArgs)]) {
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

  it("delete handler が削除・再読込し、日付を入れた文言で知らせる", () => {
    localStorage.clear();
    clearUndoOffer();
    const setTodayRecord = jest.fn();
    const setWeightInput = jest.fn();
    const setNotesInput = jest.fn();
    const setRecentRecords = jest.fn();
    const remainingRecord: WeightRecord = {
      ...savedRecord,
      id: "weight-2",
      date: "2024-01-11",
    };

    saveWeightHistory({
      [savedRecord.date]: savedRecord,
      [remainingRecord.date]: remainingRecord,
    });

    createDeleteWeightHandler({
      deleteWeight: deleteWeightRecord,
      getTodayWeightRecord: () => null,
      getWeightHistory,
      setTodayRecord,
      setWeightInput,
      setNotesInput,
      setRecentRecords,
    })("2024-01-12");

    expect(getUndoOffer()?.message).toBe("2024-01-12の記録を削除しました");
    expect(setTodayRecord).toHaveBeenCalledWith(null);
    expect(setWeightInput).toHaveBeenCalledWith("");
    expect(setNotesInput).toHaveBeenCalledWith("");
    expect(setRecentRecords).toHaveBeenCalledWith([remainingRecord]);
  });
});
