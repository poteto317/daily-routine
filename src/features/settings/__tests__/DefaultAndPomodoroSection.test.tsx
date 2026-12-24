import { fireEvent, render, screen } from "@testing-library/react";
import { DefaultAndPomodoroSection } from "../components/DefaultAndPomodoroSection";
import { DEFAULT_NOTIFICATION_FIELD } from "../helpers/defaultAndPomodoro";

const props = {
  durationInput: "30",
  setDurationInput: jest.fn(),
  notificationInput: "5",
  setNotificationInput: jest.fn(),
  pomodoroFocusInput: "25",
  setPomodoroFocusInput: jest.fn(),
  pomodoroBreakInput: "5",
  setPomodoroBreakInput: jest.fn(),
  backgroundRefreshIntervalInput: "30",
  setBackgroundRefreshIntervalInput: jest.fn(),
};

describe("DefaultAndPomodoroSection", () => {
  it("デフォルト通知時間の記載は1つだけで、入力欄に紐付いている", () => {
    render(<DefaultAndPomodoroSection {...props} />);

    expect(screen.getAllByText(DEFAULT_NOTIFICATION_FIELD.label)).toHaveLength(
      1,
    );
    expect(
      screen.getByLabelText(DEFAULT_NOTIFICATION_FIELD.label),
    ).toHaveAttribute("type", "number");
  });

  it("0分の通知は無効として入力できる", () => {
    render(<DefaultAndPomodoroSection {...props} notificationInput="0" />);
    const input = screen.getByLabelText("デフォルト通知時間（分後）");
    expect(input).toHaveAttribute("min", "0");
    expect(input).toHaveValue(0);
    expect(screen.getByText("0分で通知なし")).toBeInTheDocument();
    expect(screen.queryByText(/0～120分/)).not.toBeInTheDocument();
  });
  it("集中時間と休憩時間の入力先を区別する", () => {
    render(<DefaultAndPomodoroSection {...props} />);
    fireEvent.change(screen.getByLabelText("集中時間（分）"), {
      target: { value: "40" },
    });
    fireEvent.change(screen.getByLabelText("休憩時間（分）"), {
      target: { value: "10" },
    });
    expect(props.setPomodoroFocusInput).toHaveBeenCalledWith("40");
    expect(props.setPomodoroBreakInput).toHaveBeenCalledWith("10");
  });
  it("Betaバッジは入力欄の名前に含めずに表示する", () => {
    render(<DefaultAndPomodoroSection {...props} />);

    expect(screen.getByText("Beta").closest("label")).toBeNull();
  });
});
