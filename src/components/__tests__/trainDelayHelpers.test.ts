import {
  formatDelayLastUpdatedTime,
  getDelayMinutesText,
  getDelayReasonText,
  getDelaySeverityColorClass,
  getDelaySeverityIcon,
} from "../trainDelayHelpers";

describe("trainDelayHelpers", () => {
  it.each([
    [5, "bg-yellow-100", "ℹ️"],
    [14, "bg-yellow-100", "ℹ️"],
    [15, "bg-orange-100", "⚠️"],
    [29, "bg-orange-100", "⚠️"],
    [30, "bg-red-100", "🚨"],
  ] as const)(
    "%i分の遅延に対応する色とアイコンを返す",
    (minutes, color, icon) => {
      expect(getDelaySeverityColorClass(minutes)).toContain(color);
      expect(getDelaySeverityIcon(minutes)).toBe(icon);
    },
  );

  it("時刻・遅延分・理由テキストを整形する", () => {
    expect(formatDelayLastUpdatedTime("2026-03-07T09:05:00+09:00")).toBe(
      "09:05",
    );
    expect(getDelayMinutesText(12)).toContain("12");
    expect(getDelayReasonText("車両点検")).toContain("車両点検");
  });

  it("置換の特殊な文字を含む遅延理由もそのまま入る", () => {
    expect(getDelayReasonText("A$&B$'C")).toContain("A$&B$'C");
  });
});
