import type { MoodType } from "@/types/routine";
import { getTodayString } from "@/lib/storage/core";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import {
  deleteTrackedSession,
  saveWorkTrackerSession,
  stopWorkTrackerTimer,
} from "../page/stateActions";
import {
  deleteWorkSession,
  getTodayWorkSessions,
  saveWorkSessionHistory,
} from "../storage";

describe("work-tracker stateActions", () => {
  it("タイマー停止時に入力フォームを表示する", () => {
    const setIsRunning = jest.fn();
    const setShowInputForm = jest.fn();

    stopWorkTrackerTimer({ setIsRunning, setShowInputForm });

    expect(setIsRunning).toHaveBeenCalledWith(false);
    expect(setShowInputForm).toHaveBeenCalledWith(true);
  });

  it("無効な作業名なら保存せず false を返す", () => {
    const onInvalidWorkName = jest.fn();
    const persistSession = jest.fn();

    expect(
      saveWorkTrackerSession({
        workName: "   ",
        selectedMood: "normal",
        elapsedTime: 0,
        notes: "",
        startTime: null,
        onInvalidWorkName,
        persistSession,
        refreshSessions: jest.fn(),
        refreshTemplates: jest.fn(),
        setSessions: jest.fn(),
        setTemplates: jest.fn(),
        resetForm: jest.fn(),
      }),
    ).toBe(false);

    expect(onInvalidWorkName).toHaveBeenCalled();
    expect(persistSession).not.toHaveBeenCalled();
  });

  it("有効な作業なら保存・再取得・リセットを行う", () => {
    const persistSession = jest.fn();
    const refreshSessions = jest.fn(() => [
      {
        id: "s1",
        workTemplateId: "t1",
        workName: "設計",
        mood: "good" as MoodType,
        startTime: "2026-03-07T10:00:00.000Z",
        endTime: "2026-03-07T11:00:00.000Z",
        duration: 3600,
        createdAt: "2026-03-07T11:00:00.000Z",
      },
    ]);
    const refreshTemplates = jest.fn(() => [
      {
        id: "t1",
        name: "設計",
        createdAt: "2026-03-07T00:00:00.000Z",
        updatedAt: "2026-03-07T00:00:00.000Z",
      },
    ]);
    const setSessions = jest.fn();
    const setTemplates = jest.fn();
    const resetForm = jest.fn();
    const startTime = new Date("2026-03-07T10:00:00.000Z");

    expect(
      saveWorkTrackerSession({
        workName: "設計",
        selectedMood: "good",
        elapsedTime: 3600,
        notes: "集中",
        startTime,
        onInvalidWorkName: jest.fn(),
        persistSession,
        refreshSessions,
        refreshTemplates,
        setSessions,
        setTemplates,
        resetForm,
      }),
    ).toBe(true);

    expect(persistSession).toHaveBeenCalledWith({
      workName: "設計",
      selectedMood: "good",
      elapsedTime: 3600,
      notes: "集中",
      startTime,
    });
    expect(setSessions).toHaveBeenCalledWith(
      refreshSessions.mock.results[0].value,
    );
    expect(setTemplates).toHaveBeenCalledWith(
      refreshTemplates.mock.results[0].value,
    );
    expect(resetForm).toHaveBeenCalled();
  });

  it("削除して今日の記録を取り直し、元に戻せる", () => {
    localStorage.clear();
    clearUndoOffer();
    const sessions = ["s1", "s2"].map((id) => ({
      id,
      workTemplateId: "t1",
      workName: "実装",
      mood: "normal" as MoodType,
      startTime: "2026-03-07T12:00:00.000Z",
      endTime: "2026-03-07T12:10:00.000Z",
      duration: 600,
      createdAt: "2026-03-07T12:10:00.000Z",
    }));
    saveWorkSessionHistory({ [getTodayString()]: sessions });
    const setSessions = jest.fn();

    deleteTrackedSession({
      sessionId: "s1",
      message: "削除しました",
      removeSession: deleteWorkSession,
      refreshSessions: getTodayWorkSessions,
      setSessions,
    });
    expect(getTodayWorkSessions()).toEqual([sessions[1]]);
    expect(setSessions).toHaveBeenLastCalledWith([sessions[1]]);
    expect(getUndoOffer()?.message).toBe("削除しました");

    expect(getUndoOffer()?.undo()).toBe("restored");
    expect(getTodayWorkSessions()).toEqual(sessions);
    expect(setSessions).toHaveBeenLastCalledWith(sessions);
  });
});
