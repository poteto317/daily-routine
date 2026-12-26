import { isDay } from "../isDay";

describe("isDay", () => {
  it.each(["2026-03-07", "2024-02-29", "2000-02-29", "0001-01-01"])(
    "実在する日付 %s を受け付ける",
    (value) => {
      expect(isDay(value)).toBe(true);
    },
  );

  it.each([
    "2026-02-29",
    "1900-02-29",
    "2026-04-31",
    "2026-13-01",
    "2026-00-10",
    "2026-01-00",
    "0000-01-01",
  ])("実在しない日付と年 0000 の %s を拒否する", (value) => {
    expect(isDay(value)).toBe(false);
  });

  it.each(["", "2026-3-7", "2026/03/07", "2026-03-07T00:00:00", " 2026-03-07"])(
    "形式が違う文字列 %p を拒否する",
    (value) => {
      expect(isDay(value)).toBe(false);
    },
  );

  it.each([undefined, null, 20260307, new Date(0), ["2026-03-07"]])(
    "文字列でない値 %p を拒否する",
    (value) => {
      expect(isDay(value)).toBe(false);
    },
  );
});
