import {
  isExpenseAmountAllowedOnDate,
  isZeroAmountOnUnavailableDate,
} from "../utils/expenseAmountRule";

describe("isExpenseAmountAllowedOnDate", () => {
  const todayKey = "2026-03-07";

  it("0 より大きい金額は、過去・今日・未来のどの日付でも有効", () => {
    expect(isExpenseAmountAllowedOnDate(1, "2026-03-06", todayKey)).toBe(true);
    expect(isExpenseAmountAllowedOnDate(100, "2026-03-07", todayKey)).toBe(true);
    expect(isExpenseAmountAllowedOnDate(0.5, "2026-03-08", todayKey)).toBe(true);
  });

  it("0 円は、今日より前の日付だけ有効", () => {
    expect(isExpenseAmountAllowedOnDate(0, "2026-03-06", todayKey)).toBe(true);
    expect(isExpenseAmountAllowedOnDate(0, "2025-12-31", todayKey)).toBe(true);
  });

  it("0 円は、今日と未来の日付では無効", () => {
    expect(isExpenseAmountAllowedOnDate(0, "2026-03-07", todayKey)).toBe(false);
    expect(isExpenseAmountAllowedOnDate(0, "2026-03-08", todayKey)).toBe(false);
    expect(isExpenseAmountAllowedOnDate(0, "2027-01-01", todayKey)).toBe(false);
  });

  it("負の金額は、どの日付でも無効", () => {
    expect(isExpenseAmountAllowedOnDate(-1, "2026-03-06", todayKey)).toBe(false);
    expect(isExpenseAmountAllowedOnDate(-0.01, "2026-03-08", todayKey)).toBe(
      false,
    );
  });

  it("今日の判定は、todayKey の文字列比較で切り替わる", () => {
    expect(isExpenseAmountAllowedOnDate(0, "2026-03-07", "2026-03-07")).toBe(
      false,
    );
    expect(isExpenseAmountAllowedOnDate(0, "2026-03-07", "2026-03-08")).toBe(
      true,
    );
  });
});

describe("isZeroAmountOnUnavailableDate（入力中の文字列の判定）", () => {
  const todayKey = "2026-03-07";

  it("0 円（文字列）で、今日以降の日付なら true", () => {
    expect(isZeroAmountOnUnavailableDate("0", "2026-03-07", todayKey)).toBe(
      true,
    );
    expect(isZeroAmountOnUnavailableDate("0", "2026-03-08", todayKey)).toBe(
      true,
    );
    expect(isZeroAmountOnUnavailableDate("0.0", "2026-03-07", todayKey)).toBe(
      true,
    );
  });

  it("0 円でも、今日より前の日付なら false", () => {
    expect(isZeroAmountOnUnavailableDate("0", "2026-03-06", todayKey)).toBe(
      false,
    );
  });

  it("0 円以外・空・数値でない入力は、日付に関わらず false（別の理由で扱う）", () => {
    expect(isZeroAmountOnUnavailableDate("100", "2026-03-07", todayKey)).toBe(
      false,
    );
    expect(isZeroAmountOnUnavailableDate("", "2026-03-07", todayKey)).toBe(
      false,
    );
    expect(isZeroAmountOnUnavailableDate("abc", "2026-03-07", todayKey)).toBe(
      false,
    );
    expect(isZeroAmountOnUnavailableDate("-1", "2026-03-07", todayKey)).toBe(
      false,
    );
  });
});
