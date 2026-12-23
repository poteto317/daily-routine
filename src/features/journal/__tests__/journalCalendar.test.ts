import {
  buildJournalMonthCells,
  shiftJournalMonth,
  splitJournalEntriesByWeek,
} from "../journalCalendar";

const entry = (date: string) => ({
  id: date,
  date,
  title: date,
  content: "",
  createdAt: `${date}T00:00:00.000Z`,
  updatedAt: `${date}T00:00:00.000Z`,
});

describe("journalCalendar", () => {
  it("今週の月曜以降とそれより前に分ける（今日が日曜でも同じ週）", () => {
    const entries = ["2026-03-16", "2026-03-09", "2026-03-08"].map(entry);

    const { thisWeek, earlier } = splitJournalEntriesByWeek(
      entries,
      "2026-03-15",
    );

    expect(thisWeek.map((e) => e.date)).toEqual(["2026-03-16", "2026-03-09"]);
    expect(earlier.map((e) => e.date)).toEqual(["2026-03-08"]);
  });

  it("今日が月曜なら、今日は今週で前日はそれより前", () => {
    const entries = ["2026-03-16", "2026-03-15"].map(entry);

    const { thisWeek, earlier } = splitJournalEntriesByWeek(
      entries,
      "2026-03-16",
    );

    expect(thisWeek.map((e) => e.date)).toEqual(["2026-03-16"]);
    expect(earlier.map((e) => e.date)).toEqual(["2026-03-15"]);
  });

  it("月曜始まりで月のマスを作る", () => {
    // 2026-03-01 は日曜
    const cells = buildJournalMonthCells("2026-03");

    expect(cells.slice(0, 7)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      "2026-03-01",
    ]);
    expect(cells).toHaveLength(6 + 31);
    expect(cells.at(-1)).toBe("2026-03-31");
  });

  it("年をまたいで月を移る", () => {
    expect(shiftJournalMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftJournalMonth("2025-12", 1)).toBe("2026-01");
  });
});
