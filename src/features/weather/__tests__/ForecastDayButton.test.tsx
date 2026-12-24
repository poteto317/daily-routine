import { render, screen } from "@testing-library/react";
import { ForecastDayButton } from "../page/ForecastDayButton";

describe("ForecastDayButton", () => {
  afterEach(() => {
    jest.useRealTimers();
  });
  it("今日のバッジを残し、選択中の強調を優先する", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-02-12T15:00:00Z"));
    const forecast = {
      date: "2026-02-13",
      dayOfWeek: "金",
      weather: "sunny" as const,
      temperature: { high: 10, low: 2 },
      precipitation: 0,
      description: "快晴",
    };
    const view = (selected: boolean) => (
      <ForecastDayButton
        selected={selected}
        forecast={forecast}
        onSelectDate={jest.fn()}
      />
    );
    const { rerender } = render(view(false));
    expect(
      screen.getByRole("button", { name: /今日/, pressed: false }),
    ).toHaveClass("bg-blue-50");
    rerender(view(true));
    expect(
      screen.getByRole("button", { name: /今日/, pressed: true }),
    ).toHaveClass("bg-blue-100");
  });
});
