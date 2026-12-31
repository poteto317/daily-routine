import { fireEvent, screen, waitFor } from "@testing-library/react";
import {
  cleanupHeaderTestDefaults,
  mockDownloadFromFirestore,
  mockUploadToFirestore,
  renderHeader,
  setupHeaderTestDefaults,
} from "./Header.test-setup";
import { reloadAfterDownload } from "@/hooks/headerSyncReload";

describe("Header sync", () => {
  beforeEach(() => {
    setupHeaderTestDefaults();
  });

  afterEach(() => {
    cleanupHeaderTestDefaults();
  });

  it("アップロード押下でアップロードを実行する", async () => {
    renderHeader();
    // 認証の確認が終わるまでは押せない
    await waitFor(() => {
      expect(screen.getByLabelText("クラウドへアップロード")).toBeEnabled();
    });

    fireEvent.click(screen.getByLabelText("クラウドへアップロード"));

    expect(mockUploadToFirestore).toHaveBeenCalledTimes(1);
  });

  it("同期結果がuploadedのときアップロード完了メッセージを表示する", async () => {
    const alertSpy = jest.spyOn(window, "alert");

    renderHeader();
    // 認証の確認が終わるまでは押せない
    await waitFor(() => {
      expect(screen.getByLabelText("クラウドへアップロード")).toBeEnabled();
    });
    fireEvent.click(screen.getByLabelText("クラウドへアップロード"));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        "現在のローカルデータをクラウドへアップロードしました。",
      );
    });
  });

  it("上書き確認後は追加の通知なしでダウンロード結果を一度だけ反映する", async () => {
    renderHeader();
    const download = screen.getByLabelText("クラウドからダウンロード");
    await waitFor(() => expect(download).toBeEnabled());

    fireEvent.click(download);

    await waitFor(() => expect(reloadAfterDownload).toHaveBeenCalledTimes(1));
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(window.confirm).toHaveBeenCalledWith(
      "クラウドデータをダウンロードしてローカルデータを上書きしますか？",
    );
    expect(mockDownloadFromFirestore).toHaveBeenCalledTimes(1);
    expect(mockDownloadFromFirestore).toHaveBeenCalledWith({ reload: false });
    expect(window.alert).not.toHaveBeenCalled();
  });
});
