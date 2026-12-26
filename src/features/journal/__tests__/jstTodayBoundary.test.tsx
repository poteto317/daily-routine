/**
 * TZ=UTC で実行すること（`npm run test:jst-boundary`）。
 * `npm test` は TZ=Asia/Tokyo で動き、端末の日付と日本時間の日付が一致するため、
 * 端末の日付を使う実装に戻しても緑になる。
 */
import { act, renderHook } from "@testing-library/react";
import {
  getJournalEntry,
  getTodayJournalEntry,
  saveJournalEntry,
} from "../storage";
import { useJournalPageState } from "../useJournalPageState";
import { useJournalSaveEntryAction } from "../useJournalSaveEntryAction";
import { useJournalUpdateEntryAction } from "../useJournalUpdateEntryAction";

const DEVICE_TODAY = "2026-03-07";
const JST_TODAY = "2026-03-08";

describe("日記の今日は、端末の時刻帯が違っても日本時間の日付になる", () => {
  beforeEach(() => {
    localStorage.clear();
    // UTC 3/7 15:30 = 日本時間 3/8 0:30
    jest.useFakeTimers().setSystemTime(new Date("2026-03-07T15:30:00.000Z"));
    jest.spyOn(window, "alert").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    localStorage.clear();
  });

  it("画面の今日", () => {
    const { result } = renderHook(() => useJournalPageState());

    expect(result.current.today).toBe(JST_TODAY);
  });

  it("題名を入力すると決まる日付", () => {
    const { result } = renderHook(() => useJournalPageState());

    act(() => result.current.handleTitleChange("夜の記録"));

    expect(result.current.dateInput).toBe(JST_TODAY);
  });

  it("日付を選ばずに保存した記録の日付", () => {
    const { result } = renderHook(() =>
      useJournalSaveEntryAction({
        titleInput: "夜の記録",
        contentInput: "本文",
        dateInput: null,
        loadData: jest.fn(),
        setShowForm: jest.fn(),
      }),
    );

    act(() => result.current());

    expect(getJournalEntry(JST_TODAY)?.title).toBe("夜の記録");
    expect(getJournalEntry(DEVICE_TODAY)).toBeNull();
  });

  it("前日の記録を日本時間の今日へ移しても、未来日として拒否しない", () => {
    saveJournalEntry(DEVICE_TODAY, "前日の記録", "本文");
    const entryId = getJournalEntry(DEVICE_TODAY)!.id;
    const { result } = renderHook(() =>
      useJournalUpdateEntryAction({
        entryId,
        originalDate: DEVICE_TODAY,
        dateInput: JST_TODAY,
        titleInput: "前日の記録",
        contentInput: "本文",
        loadData: jest.fn(),
        closeForm: jest.fn(),
      }),
    );

    act(() => result.current());

    expect(window.alert).not.toHaveBeenCalled();
    expect(getJournalEntry(JST_TODAY)?.id).toBe(entryId);
  });

  it("今日の記録として読む日付", () => {
    saveJournalEntry(DEVICE_TODAY, "前日の記録", "本文");
    saveJournalEntry(JST_TODAY, "今日の記録", "本文");

    expect(getTodayJournalEntry()?.title).toBe("今日の記録");
  });
});
