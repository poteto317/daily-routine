import ProgressBar from "../ProgressBar";
import { act, screen, waitFor } from "@testing-library/react";
import { renderProgressBar } from "./ProgressBar.test-utils";

describe("ProgressBar initial", () => {
  it("マウント前は0%を表示", () => {
    renderProgressBar({
      completedMinutes: 30,
      totalMinutes: 120,
      progressPercentage: 25,
    });

    expect(screen.getByText("0% 完了")).toBeInTheDocument();
  });

  it("マウント後は実際の進捗を表示", async () => {
    renderProgressBar({
      completedMinutes: 30,
      totalMinutes: 120,
      progressPercentage: 25,
    });

    await waitFor(() => {
      expect(screen.getByText("25% 完了")).toBeInTheDocument();
    });
  });

  it("初回タイマーの前後で変更された最新の値を表示する", () => {
    jest.useFakeTimers();
    try {
      const { rerender } = renderProgressBar({
        completedMinutes: 0,
        totalMinutes: 60,
        progressPercentage: 0,
      });
      rerender(
        <ProgressBar
          completedMinutes={30}
          totalMinutes={60}
          progressPercentage={50}
        />,
      );
      expect(screen.getByText("0分 / 0分")).toBeInTheDocument();
      act(() => jest.advanceTimersByTime(0));
      expect(screen.getByText("50% 完了")).toBeInTheDocument();
      expect(screen.getByText("30分 / 1時間")).toBeInTheDocument();
      rerender(
        <ProgressBar
          completedMinutes={60}
          totalMinutes={60}
          progressPercentage={100}
        />,
      );
      expect(screen.getByText("100% 完了")).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  it("表示前に破棄するとタイマーを解除する", () => {
    jest.useFakeTimers();
    try {
      const { unmount } = renderProgressBar({
        completedMinutes: 5,
        totalMinutes: 10,
        progressPercentage: 50,
      });
      expect(jest.getTimerCount()).toBe(1);
      unmount();
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
