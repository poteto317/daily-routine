import {
  getRemovableMonths,
  mergeDailyHistoryDocs,
  monthKeyOfDate,
  parseStoredMonthKeys,
  splitDailyHistoryFromPayload,
} from "../sync/dailyHistoryFormat";
import type { DailyHistory } from "@/types/routine";

const entryOf = (date: string): DailyHistory => ({
  date,
  completedRoutineIds: ["r1"],
  routineSnapshots: [],
});

describe("dailyHistoryFormat", () => {
  describe("monthKeyOfDate", () => {
    it("YYYY-MM- 形式は先頭 7 文字を返す", () => {
      expect(monthKeyOfDate("2026-12-26")).toBe("2026-12");
      expect(monthKeyOfDate("2026-01-01")).toBe("2026-01");
    });

    it("形式外は other を返す", () => {
      expect(monthKeyOfDate("invalid")).toBe("other");
      expect(monthKeyOfDate("2026-1-1")).toBe("other");
      expect(monthKeyOfDate("")).toBe("other");
    });
  });

  describe("splitDailyHistoryFromPayload", () => {
    it("複数月の dailyHistory を昇順一意の月キーで分割し、basePayload から除外する", () => {
      const payload = {
        routines: [],
        dailyHistory: {
          "2026-12-02": entryOf("2026-12-02"),
          "2026-10-15": entryOf("2026-10-15"),
          "2026-12-01": entryOf("2026-12-01"),
          legacy: entryOf("legacy"),
        },
      };
      const result = splitDailyHistoryFromPayload(payload);
      expect("dailyHistory" in result.basePayload).toBe(false);
      expect(result.basePayload).toEqual({ routines: [] });
      expect(result.months).toEqual(["2026-10", "2026-12", "other"]);
      expect(Object.keys(result.monthEntries.get("2026-12") ?? {}).sort()).toEqual([
        "2026-12-01",
        "2026-12-02",
      ]);
      expect(Object.keys(result.monthEntries.get("2026-10") ?? {})).toEqual([
        "2026-10-15",
      ]);
      expect(Object.keys(result.monthEntries.get("other") ?? {})).toEqual([
        "legacy",
      ]);
    });

    it("空オブジェクトや undefined では months が空配列になる", () => {
      expect(splitDailyHistoryFromPayload({ dailyHistory: {} }).months).toEqual(
        [],
      );
      expect(splitDailyHistoryFromPayload({}).months).toEqual([]);
    });
  });

  describe("parseStoredMonthKeys", () => {
    it("undefined のみ missing（旧形式）を返す", () => {
      expect(parseStoredMonthKeys(undefined)).toEqual({ kind: "missing" });
    });

    it("文字列配列で各要素が非空かつスラッシュ無しなら valid を返す", () => {
      expect(parseStoredMonthKeys([])).toEqual({ kind: "valid", months: [] });
      expect(parseStoredMonthKeys(["2026-01", "other"])).toEqual({
        kind: "valid",
        months: ["2026-01", "other"],
      });
    });

    it.each([
      null,
      "2026-01",
      123,
      {},
      [123],
      [""],
      ["2026/01"],
      ["."],
      [".."],
      ["__name__"],
      ["2026-01", null],
    ])("不正値 %j では invalid を返す", (raw) => {
      expect(parseStoredMonthKeys(raw)).toEqual({ kind: "invalid" });
    });
  });

  describe("getRemovableMonths", () => {
    it("読めた月一覧はそのまま返す", () => {
      expect(
        getRemovableMonths({ kind: "valid", months: ["2026-01", "other"] }),
      ).toEqual(["2026-01", "other"]);
    });

    // 例外にすると、月一覧の壊れた利用者がアップロードも履歴の削除もできなくなる
    it.each([undefined, null, ["2026/01"]])(
      "旧形式や壊れた月一覧 %j は、止めずに空にする",
      (raw) => {
        expect(getRemovableMonths(parseStoredMonthKeys(raw))).toEqual([]);
      },
    );
  });

  describe("mergeDailyHistoryDocs", () => {
    it("全月が揃っていればマージし、余分な月文書は無視する", () => {
      const merged = mergeDailyHistoryDocs(
        ["2026-10", "2026-12"],
        [
          { id: "2026-10", entries: { "2026-10-01": entryOf("2026-10-01") } },
          { id: "2026-12", entries: { "2026-12-01": entryOf("2026-12-01") } },
          { id: "2026-11", entries: { "2026-11-01": entryOf("2026-11-01") } },
        ],
      );
      expect(merged).toEqual({
        "2026-10-01": entryOf("2026-10-01"),
        "2026-12-01": entryOf("2026-12-01"),
      });
    });

    it("1 ヶ月でも欠損しているか entries が不正なら null を返す", () => {
      expect(
        mergeDailyHistoryDocs(
          ["2026-10", "2026-12"],
          [{ id: "2026-10", entries: { "2026-10-01": entryOf("2026-10-01") } }],
        ),
      ).toBeNull();
      expect(
        mergeDailyHistoryDocs(["2026-10"], [{ id: "2026-10" }]),
      ).toBeNull();
      expect(
        mergeDailyHistoryDocs(["2026-10"], [{ id: "2026-10", entries: null }]),
      ).toBeNull();
      expect(
        mergeDailyHistoryDocs(["2026-10"], [{ id: "2026-10", entries: [] }]),
      ).toBeNull();
    });
  });
});
