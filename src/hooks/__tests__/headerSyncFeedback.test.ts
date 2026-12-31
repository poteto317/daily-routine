import { applyHeaderSyncFeedback } from "@/hooks/headerSyncFeedback";

describe("applyHeaderSyncFeedback", () => {
  it("uploaded は alert のみ表示する", () => {
    const showAlert = jest.fn();
    const reload = jest.fn();

    applyHeaderSyncFeedback({
      result: "uploaded",
      showAlert,
      reload,
    });

    expect(showAlert).toHaveBeenCalledWith(
      "現在のローカルデータをクラウドへアップロードしました。",
    );
    expect(reload).not.toHaveBeenCalled();
  });

  it("downloaded は alert なしで一度だけ reload する", () => {
    const showAlert = jest.fn();
    const reload = jest.fn();

    applyHeaderSyncFeedback({
      result: "downloaded",
      showAlert,
      reload,
    });

    expect(showAlert).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("failed はエラーを表示し、再読み込みしない", () => {
    const showAlert = jest.fn();
    const reload = jest.fn();

    applyHeaderSyncFeedback({ result: "failed", showAlert, reload });

    expect(showAlert).toHaveBeenCalledWith(
      "同期に失敗しました。通信状況を確認して再試行してください。",
    );
    expect(reload).not.toHaveBeenCalled();
  });

  it.each(["skipped", "cancelled"] as const)("%s は何もしない", (result) => {
    const showAlert = jest.fn();
    const reload = jest.fn();

    applyHeaderSyncFeedback({ result, showAlert, reload });

    expect(showAlert).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
