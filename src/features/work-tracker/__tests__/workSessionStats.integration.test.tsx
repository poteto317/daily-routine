import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getTodayString } from "@/lib/storage/core";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import type { WorkSession, WorkSessionHistory } from "@/types/routine";
import { WorkTrackerPage } from "../WorkTrackerPage";
import {
  getWorkSessionHistory,
  saveWorkSessionHistory,
  saveWorkTemplates,
} from "../storage";
import { STORAGE_KEY_WORK_SESSIONS } from "../storageKeys";

const TODAY = getTodayString();

const makeSession = (
  id: string,
  duration: number,
  createdAt = `${TODAY}T0${duration % 10}:00:00.000Z`,
): WorkSession => ({
  id,
  workTemplateId: "t1",
  workName: "設計",
  mood: "good",
  startTime: createdAt,
  createdAt,
  duration,
});

const pastSession = makeSession("past", 600, "2020-01-01T00:00:00.000Z");

const setUp = (
  history: WorkSessionHistory,
  templateNames: string[] = ["設計"],
) => {
  saveWorkTemplates(
    templateNames.map((name, index) => ({
      id: `t${index + 1}`,
      name,
      createdAt: "2020-01-01T00:00:00.000Z",
      updatedAt: "2020-01-01T00:00:00.000Z",
    })),
  );
  saveWorkSessionHistory(history);
};

const openForm = () => {
  fireEvent.click(screen.getByText("▶️ スタート"));
  fireEvent.click(screen.getByText("⏹️ ストップ"));
  return screen.getByPlaceholderText("例: プロジェクト資料作成");
};
const suggestion = () => screen.getByRole("button", { name: /^設計/ });
const insightsTitle = () => screen.getByText(/「設計」の過去の記録$/);
const deleteLatest = () =>
  fireEvent.click(screen.getAllByRole("button", { name: "削除" })[0]);
const save = () => fireEvent.click(screen.getByText("💾 記録を保存"));

/** 履歴のキーを localStorage から読んだ回数を、操作ごとに数える。 */
const countHistoryReads = (action: () => void) => {
  const getItem = jest.spyOn(Storage.prototype, "getItem");
  action();
  const reads = getItem.mock.calls.filter(([key]) =>
    key.includes(STORAGE_KEY_WORK_SESSIONS),
  ).length;
  getItem.mockRestore();
  return reads;
};

describe("作業記録の統計", () => {
  beforeEach(() => {
    localStorage.clear();
    clearUndoOffer();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
  });

  it("作業名の入力と候補の選択では、保存データを解析しない", async () => {
    setUp({ "2020-01-01": [pastSession], [TODAY]: [makeSession("a", 301)] });
    render(<WorkTrackerPage />);
    const input = openForm();
    const parse = jest.spyOn(JSON, "parse");

    await userEvent.type(input, "設計");
    expect(suggestion()).toHaveTextContent("2回");
    await userEvent.click(suggestion());

    expect(insightsTitle()).toBeInTheDocument();
    expect(parse).not.toHaveBeenCalled();
  });

  it("履歴を読む回数は、記録と候補の件数によらない", () => {
    const readsFor = (count: number, names: string[]) => {
      localStorage.clear();
      setUp(
        {
          "2020-01-01": [pastSession],
          [TODAY]: Array.from({ length: count }, (_, index) =>
            makeSession(`s${index}`, 301 + index),
          ),
        },
        names,
      );
      let unmount = () => {};
      const open = countHistoryReads(() => {
        unmount = render(<WorkTrackerPage />).unmount;
      });
      fireEvent.change(openForm(), { target: { value: "設計" } });
      const add = countHistoryReads(save);
      const remove = countHistoryReads(deleteLatest);
      unmount();
      return { open, add, remove };
    };

    const few = readsFor(1, ["設計"]);
    expect(few.open).toBeGreaterThan(0);
    expect(readsFor(8, ["設計", "設計1", "設計2", "設計3", "設計4"])).toEqual(
      few,
    );
  });

  it("入力の画面を開いたまま削除すると、候補・選んだテンプレートの履歴・ほかの行が新しい件数になる", async () => {
    setUp({
      "2020-01-01": [pastSession],
      [TODAY]: [makeSession("a", 301), makeSession("b", 302)],
    });
    render(<WorkTrackerPage />);
    const input = openForm();
    await userEvent.type(input, "設計");
    await userEvent.click(suggestion());
    const insightCount = () =>
      within(insightsTitle().parentElement!).getByText("回数")
        .nextElementSibling;
    expect(insightCount()).toHaveTextContent("3");
    expect(screen.getAllByText(/回数: 3/)).toHaveLength(2);

    deleteLatest();

    expect(insightCount()).toHaveTextContent("2");
    expect(screen.getAllByText(/回数: 2/)).toHaveLength(1);
    fireEvent.focus(input);
    expect(suggestion()).toHaveTextContent("2回");
  });

  it("確認なしで削除し、元に戻すと表示と保存データが戻る", () => {
    const confirm = jest.spyOn(window, "confirm");
    const history = { [TODAY]: [makeSession("a", 301)] };
    setUp(history);
    render(<WorkTrackerPage />);

    deleteLatest();

    expect(confirm).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "削除" })).toBeNull();
    expect(getWorkSessionHistory()).toEqual({ [TODAY]: [] });

    act(() => {
      getUndoOffer()?.undo();
    });

    expect(screen.getByRole("button", { name: "削除" })).toBeInTheDocument();
    expect(getWorkSessionHistory()).toEqual(history);
  });

  it("保存すると、今日の全行と、次に開いた候補の件数が増える", () => {
    setUp({ "2020-01-01": [pastSession], [TODAY]: [makeSession("a", 301)] });
    render(<WorkTrackerPage />);
    fireEvent.change(openForm(), { target: { value: "設計" } });

    save();

    expect(screen.getAllByText(/回数: 3/)).toHaveLength(2);
    fireEvent.change(openForm(), { target: { value: "設計" } });
    expect(suggestion()).toHaveTextContent("3回");
  });

  it("過去の日の中身が壊れていても画面を開け、追加しても保存データに残す", () => {
    const broken = {
      "2020-01-01": [null, pastSession],
      "2020-01-02": { broken: true },
    };
    setUp(broken as never);
    render(<WorkTrackerPage />);
    fireEvent.change(openForm(), { target: { value: "設計" } });
    expect(suggestion()).toHaveTextContent("1回");

    save();

    expect(getWorkSessionHistory()).toEqual({
      ...broken,
      [TODAY]: [expect.objectContaining({ workName: "設計" })],
    });
  });

  it.each(["{", "[]", "null"])(
    "保存データの全体が %s でも、記録なしとして画面を開ける",
    (stored) => {
      setUp({});
      const key = Object.keys(localStorage).find((name) =>
        name.includes(STORAGE_KEY_WORK_SESSIONS),
      );
      expect(key).toBeDefined();
      localStorage.setItem(key!, stored);
      jest.spyOn(console, "error").mockImplementation(() => {});

      render(<WorkTrackerPage />);
      fireEvent.change(openForm(), { target: { value: "設計" } });
      expect(suggestion()).not.toHaveTextContent("回");
      expect(screen.queryByRole("button", { name: "削除" })).toBeNull();
    },
  );
});
