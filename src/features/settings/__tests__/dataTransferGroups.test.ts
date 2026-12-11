import {
  saveDailyProgress,
  saveMonthlyHistory,
} from "@/features/routine/storage";
import { ALL_TRANSFER_OPTIONS } from "../state/constants";
import { TRANSFER_GROUPS } from "../state/dataTransferGroups";

describe("TRANSFER_GROUPS", () => {
  it("TransferOptions の全キーを過不足なく持つ", () => {
    // 表と型がずれると、選択できるのに何も出力されない項目が生まれる
    expect(TRANSFER_GROUPS.map((group) => group.key).sort()).toEqual(
      Object.keys(ALL_TRANSFER_OPTIONS).sort(),
    );
  });

  it("キーが重複していない", () => {
    const keys = TRANSFER_GROUPS.map((group) => group.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("すべてのグループがラベルを持つ", () => {
    TRANSFER_GROUPS.forEach((group) => {
      expect(group.label.length).toBeGreaterThan(0);
    });
  });

  it("グループ間で JSON のキーが衝突しない", () => {
    // 書き出しは各グループの結果を 1 つのオブジェクトに畳み込む。
    // キーが重なると、後のグループが前のグループのデータを黙って上書きする。
    const keys = TRANSFER_GROUPS.flatMap((group) =>
      Object.keys(group.collect()),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("書き出したキーはすべて取り込みの対象になっている", () => {
    // 書き出しているのに復元されないキーがあると、往復しても戻らない。
    // 進捗のように「その日の記録が無ければ何も書き出さない」グループもあるため、
    // キーを書き出した場合だけを対象にする。
    TRANSFER_GROUPS.forEach((group) => {
      const exportedKeys = Object.keys(group.collect());
      if (exportedKeys.length === 0) return;

      const filled = Object.fromEntries(exportedKeys.map((key) => [key, []]));
      expect(group.hasData(filled)).toBe(true);
    });
  });

  it("進捗と履歴は別名で書き出し、同期キーを含めない", () => {
    localStorage.clear();
    saveDailyProgress({
      date: "2026-08-13",
      completedRoutineIds: ["routine-1"],
      lastResetTime: "2026-08-13T00:00:00.000Z",
    });
    saveMonthlyHistory({
      "2026-08-13": {
        date: "2026-08-13",
        completedRoutineIds: ["routine-1"],
        routineSnapshots: [],
      },
    });

    const progressKeys = Object.keys(
      TRANSFER_GROUPS.find((group) => group.key === "progress")!.collect(),
    );
    const historyKeys = Object.keys(
      TRANSFER_GROUPS.find((group) => group.key === "history")!.collect(),
    );

    expect(progressKeys).toEqual(["progress"]);
    expect(historyKeys).toEqual(["history"]);
    expect(progressKeys).not.toContain("dailyProgress");
    expect(historyKeys).not.toContain("dailyHistory");
    localStorage.clear();
  });

  it("進捗が無い日は progress も dailyProgress も書き出さない", () => {
    localStorage.clear();

    expect(
      TRANSFER_GROUPS.find((group) => group.key === "progress")!.collect(),
    ).toEqual({});
  });

  it("ラベルが重複していない", () => {
    // 確認ダイアログでどのデータを入れ替えるのか判別できなくなる
    const labels = TRANSFER_GROUPS.map((group) => group.label);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
