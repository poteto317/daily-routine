import { fireEvent, render, screen } from "@testing-library/react";
import { AppUpdateNotifier } from "../AppUpdateNotifier";
import type { AppUpdateStatus } from "../types";
import { useAppUpdate } from "../useAppUpdate";

jest.mock("../useAppUpdate");

const update = jest.fn();
const dismiss = jest.fn();
const showModal = jest.fn(function (this: HTMLDialogElement) {
  this.open = true;
});
const close = jest.fn(function (this: HTMLDialogElement) {
  this.open = false;
});

const renderStatus = (status: AppUpdateStatus) => {
  jest.mocked(useAppUpdate).mockReturnValue({ status, update, dismiss });
  return render(<AppUpdateNotifier currentVersion="v1" />);
};

beforeAll(() => {
  // jsdom には dialog を開閉する機能が無い
  Object.assign(HTMLDialogElement.prototype, { showModal, close });
});

afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

beforeEach(() => jest.clearAllMocks());

describe("AppUpdateNotifier", () => {
  it("表示中の版を渡し、知らせることが無ければ何も出さない", () => {
    const { container } = renderStatus("idle");
    expect(useAppUpdate).toHaveBeenCalledWith("v1");
    expect(container).toBeEmptyDOMElement();
  });

  it("新しい版があれば、入力とタイマーが消えることを添えて知らせる", () => {
    renderStatus("available");
    expect(screen.getByRole("status")).toHaveTextContent(
      "新しいバージョンがあります。更新すると、入力中の内容と計測中のタイマーは消えます。",
    );
  });

  it("失敗を知らせ、もう一度押せる", () => {
    renderStatus("failed");
    expect(screen.getByRole("status")).toHaveTextContent(
      "更新できませんでした。",
    );
    fireEvent.click(screen.getByRole("button", { name: "更新" }));
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("「更新」は更新だけ、「あとで」は閉じる処理だけを呼ぶ", () => {
    renderStatus("available");
    fireEvent.click(screen.getByRole("button", { name: "更新" }));
    expect(update).toHaveBeenCalledTimes(1);
    expect(dismiss).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "あとで" }));
    expect(update).toHaveBeenCalledTimes(1);
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it("更新中はモーダルを出し、キーの操作を背後の画面へ渡さない", () => {
    const behind = jest.fn();
    document.addEventListener("keydown", behind);
    const { unmount } = renderStatus("updating");
    const dialog = screen.getByRole("dialog", { name: "更新中…" });

    expect(showModal).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    for (const target of [dialog, document.body]) {
      // 戻り値の false は、既定の動作（モーダルを閉じる）を止めたことを表す
      expect(fireEvent.keyDown(target, { key: "Escape" })).toBe(false);
      fireEvent.keyDown(target, { key: "z", ctrlKey: true });
    }
    expect(fireEvent(dialog, new Event("cancel", { cancelable: true }))).toBe(
      false,
    );
    expect(behind).not.toHaveBeenCalled();

    unmount();
    expect(close).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(behind).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", behind);
  });

  it("更新中にブラウザがモーダルを閉じたら、開き直す", () => {
    const { unmount } = renderStatus("updating");
    const dialog = screen.getByRole<HTMLDialogElement>("dialog");

    fireEvent(dialog, new Event("close"));
    expect(showModal).toHaveBeenCalledTimes(1);

    dialog.open = false;
    fireEvent(dialog, new Event("close"));
    expect(showModal).toHaveBeenCalledTimes(2);

    unmount();
    fireEvent(dialog, new Event("close"));
    expect(showModal).toHaveBeenCalledTimes(2);
  });
});
