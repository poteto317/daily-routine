import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotificationTestSection } from "../components/NotificationTestSection";
import texts from "../locales/ja.json";

const { buttonLabels, errorHint, swLogTitle, clearLogLabel } =
  texts.notificationTest;

const createProps = () => ({
  notificationStatus: "idle" as const,
  debugMessage: "",
  swLogs: [] as string[],
  clearLogs: jest.fn(),
  handleTestNotification: jest.fn().mockResolvedValue(undefined),
});

describe("通知テスト", () => {
  it("送信中は再送を防ぎ、失敗後は再試行できる", async () => {
    const user = userEvent.setup();
    const props = createProps();
    const { rerender } = render(
      <NotificationTestSection {...props} notificationStatus="testing" />,
    );
    const sending = screen.getByRole("button", { name: buttonLabels.testing });
    expect(sending).toBeDisabled();
    await user.click(sending);
    expect(props.handleTestNotification).not.toHaveBeenCalled();
    expect(screen.queryByText(errorHint)).not.toBeInTheDocument();

    rerender(<NotificationTestSection {...props} notificationStatus="error" />);
    expect(screen.getByText(errorHint)).toBeVisible();
    await user.click(screen.getByRole("button", { name: buttonLabels.error }));
    expect(props.handleTestNotification).toHaveBeenCalledTimes(1);
  });

  it("失敗の詳細がある場合は一般的な許可案内を重ねない", () => {
    render(
      <NotificationTestSection
        {...createProps()}
        notificationStatus="error"
        debugMessage="通知の登録に失敗しました"
      />,
    );
    expect(screen.getByText("通知の登録に失敗しました")).toBeVisible();
    expect(screen.queryByText(errorHint)).not.toBeInTheDocument();
  });

  it("ログがあるときだけ一覧とクリア操作を表示する", async () => {
    const user = userEvent.setup();
    const props = createProps();
    const { rerender } = render(
      <NotificationTestSection {...props} swLogs={["受信", "表示完了"]} />,
    );
    expect(screen.getByText(swLogTitle)).toBeVisible();
    expect(screen.getByText("受信")).toBeVisible();
    expect(screen.getByText("表示完了")).toBeVisible();
    await user.click(screen.getByRole("button", { name: clearLogLabel }));
    expect(props.clearLogs).toHaveBeenCalledTimes(1);
    expect(props.handleTestNotification).not.toHaveBeenCalled();

    rerender(<NotificationTestSection {...props} />);
    expect(screen.queryByText(swLogTitle)).not.toBeInTheDocument();
    expect(screen.queryByText("受信")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: clearLogLabel })).toBeNull();
  });
});
