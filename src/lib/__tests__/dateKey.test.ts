import { isDateKey, isDateKeyFormat, isRealDate } from "../dateKey";

const REAL_DATES = [
  "2026-03-07",
  "2024-02-29",
  "2028-02-29",
  "2000-02-29",
  "2099-12-31",
  // 0〜99 年を 1900 年代に読み替えない。0000 年はうるう年として扱う
  "0000-01-01",
  "0000-02-29",
  "0050-01-01",
  "0099-12-31",
];

const UNREAL_DATES = [
  "2023-02-29",
  "2026-02-29",
  "1900-02-29",
  "2026-02-30",
  "2026-04-31",
  "2024-13-01",
  "2026-00-10",
  "2026-01-00",
  "0000-02-30",
  "0050-02-30",
];

const WRONG_FORMATS = [
  "",
  "2026-3-7",
  "2024-1-01",
  "2026/03/07",
  "123456-01-01",
  "2026-03-07T00:00:00Z",
  " 2026-03-07",
  "abc",
];

describe("isDateKeyFormat", () => {
  it.each([...REAL_DATES, ...UNREAL_DATES])(
    "YYYY-MM-DD の形なら、実在しなくても true（%s）",
    (value) => {
      expect(isDateKeyFormat(value)).toBe(true);
    },
  );

  it.each(WRONG_FORMATS)("形式違いは false（%s）", (value) => {
    expect(isDateKeyFormat(value)).toBe(false);
  });
});

describe("isRealDate", () => {
  it.each(REAL_DATES)("暦に実在すれば true（%s）", (value) => {
    expect(isRealDate(value)).toBe(true);
  });

  it.each(UNREAL_DATES)("暦に実在しなければ false（%s）", (value) => {
    expect(isRealDate(value)).toBe(false);
  });
});

describe("isDateKey", () => {
  it.each(REAL_DATES)("形式どおりで実在する日付は true（%s）", (value) => {
    expect(isDateKey(value)).toBe(true);
  });

  it.each([...UNREAL_DATES, ...WRONG_FORMATS])(
    "空・形式違い・実在しない日付は false（%s）",
    (value) => {
      expect(isDateKey(value)).toBe(false);
    },
  );
});
