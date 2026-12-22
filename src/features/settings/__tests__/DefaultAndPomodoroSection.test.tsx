import { render, screen } from "@testing-library/react";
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

  it("Betaバッジは入力欄の名前に含めずに表示する", () => {
    render(<DefaultAndPomodoroSection {...props} />);

    expect(screen.getByText("Beta").closest("label")).toBeNull();
  });
});
