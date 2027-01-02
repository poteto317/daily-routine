import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import journalTexts from "../../locales/ja.json";
import {
  deleteWeeklyLogAndReload,
  saveWeeklyLogAndReload,
} from "../weeklyLogActions";
import { getWeeklyLogHistory, saveWeeklyLogHistory } from "../weeklyLogStorage";
import { entry } from "./weeklyLogFixture";

const WEEK = "2026-11-02";

describe("saveWeeklyLogAndReload", () => {
  const setup = (saved: boolean) => ({
    reloadData: jest.fn(),
    closeForm: jest.fn(),
    saveLog: jest.fn(() => saved),
    alertFn: jest.fn(),
  });

  it.each(["", "   ", "\n\t "])(
    "内容が空白のみ(%j)なら警告して保存も再読み込みもしない",
    (content) => {
      const deps = setup(true);
      const result = saveWeeklyLogAndReload({
        weekStart: WEEK,
        content,
        ...deps,
      });
      expect(result).toBe(false);
      expect(deps.alertFn).toHaveBeenCalledWith(
        journalTexts.weeklyLog.alertMissingContent,
      );
      expect(deps.saveLog).not.toHaveBeenCalled();
      expect(deps.reloadData).not.toHaveBeenCalled();
      expect(deps.closeForm).not.toHaveBeenCalled();
    },
  );

  it("保存に成功したら再読み込みしてフォームを閉じ true を返す", () => {
    const deps = setup(true);
    const result = saveWeeklyLogAndReload({
      weekStart: WEEK,
      content: "内容",
      ...deps,
    });
    expect(result).toBe(true);
    expect(deps.saveLog).toHaveBeenCalledWith(WEEK, "内容");
    expect(deps.reloadData).toHaveBeenCalledTimes(1);
    expect(deps.closeForm).toHaveBeenCalledTimes(1);
    expect(deps.alertFn).not.toHaveBeenCalled();
  });

  it("保存に失敗しても再読み込みするがフォームは閉じず false を返す", () => {
    const deps = setup(false);
    const result = saveWeeklyLogAndReload({
      weekStart: WEEK,
      content: "内容",
      ...deps,
    });
    expect(result).toBe(false);
    expect(deps.reloadData).toHaveBeenCalledTimes(1);
    expect(deps.closeForm).not.toHaveBeenCalled();
  });
});

describe("deleteWeeklyLogAndReload", () => {
  const history = { [WEEK]: entry(WEEK) };

  beforeEach(() => {
    localStorage.clear();
    clearUndoOffer();
    saveWeeklyLogHistory(history);
  });

  it("対象の週を削除して再読み込みし、元に戻せる", () => {
    const reloadData = jest.fn();
    deleteWeeklyLogAndReload({ weekStart: WEEK, reloadData });
    expect(getWeeklyLogHistory()).toEqual({});
    expect(reloadData).toHaveBeenCalledTimes(1);
    expect(getUndoOffer()?.message).toBe(
      "2026年11月2日（月）開始の週の業務日誌を削除しました",
    );

    expect(getUndoOffer()?.undo()).toBe("restored");
    expect(getWeeklyLogHistory()).toEqual(history);
    expect(reloadData).toHaveBeenCalledTimes(2);
  });

  it("削除に失敗しても再読み込みし、元に戻す提案は出さない", () => {
    const reloadData = jest.fn();
    deleteWeeklyLogAndReload({
      weekStart: WEEK,
      reloadData,
      deleteLog: () => false,
    });
    expect(reloadData).toHaveBeenCalledTimes(1);
    expect(getUndoOffer()).toBeNull();
  });
});
