import { StrictMode } from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { captureFrame } from "@/lib/photo/preparePhoto";
import { ReceiptPhotoPicker } from "../ReceiptPhotoPicker";

jest.mock("@/lib/photo/preparePhoto", () => ({
  captureFrame: jest.fn(() => "jpeg"),
}));
const original = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
const originalMatch = window.matchMedia;
const request = jest.fn();
const stop = jest.fn();
const track = {
  stop,
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
};
const stream = { getTracks: () => [track] };
const onPhoto = jest.fn();
const mount = () =>
  render(
    <StrictMode>
      <ReceiptPhotoPicker onPhoto={onPhoto} />
    </StrictMode>,
  );
const clickCamera = () => fireEvent.click(screen.getByText("レシートを撮る"));
const preview = async () => {
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  const video = screen.getByLabelText("カメラの映像");
  await waitFor(() =>
    expect((video as HTMLVideoElement).srcObject).toBe(stream),
  );
  return video;
};
beforeEach(() => {
  jest.clearAllMocks();
  window.matchMedia = jest.fn(() => ({
    matches: true,
  })) as unknown as typeof window.matchMedia;
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: request },
  });
  request.mockResolvedValue(stream);
  jest.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
});
afterEach(() => {
  jest.restoreAllMocks();
  window.matchMedia = originalMatch;
  if (original) Object.defineProperty(navigator, "mediaDevices", original);
  else Reflect.deleteProperty(navigator, "mediaDevices");
});

it("操作後に音声なしで開き、ボタンを押した1フレームだけを渡して停止する", async () => {
  mount();
  expect(request).not.toHaveBeenCalled();
  clickCamera();
  const video = await preview();
  expect(request).toHaveBeenCalledWith({
    audio: false,
    video: expect.objectContaining({ facingMode: { ideal: "environment" } }),
  });
  const button = screen.getByRole("button", { name: "撮影して読み取る" });
  expect(button).toBeDisabled();
  fireEvent.loadedData(video);
  expect(onPhoto).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(captureFrame).toHaveBeenCalledWith(video);
  expect(onPhoto).toHaveBeenCalledWith({ jpeg: "jpeg" });
  expect(stop).toHaveBeenCalledTimes(1);
  expect((video as HTMLVideoElement).srcObject).toBeNull();
});

it.each(["cancel", "pagehide", "unmount"])(
  "撮影前の終了でも映像を残さない %s",
  async (action) => {
    const { unmount } = mount();
    clickCamera();
    await preview();
    if (action === "cancel")
      fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    else if (action === "pagehide") fireEvent(window, new Event("pagehide"));
    else unmount();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(onPhoto).not.toHaveBeenCalled();
  },
);

it("中止後にカメラが許可されても使わず停止する", async () => {
  let resolve!: (value: typeof stream) => void;
  request.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  mount();
  clickCamera();
  await waitFor(() => expect(request).toHaveBeenCalled());
  fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
  await act(async () => resolve(stream));
  expect(stop).toHaveBeenCalledTimes(1);
  expect(onPhoto).not.toHaveBeenCalled();
});

it("カメラが拒否されても画像選択は利用できる", async () => {
  request.mockRejectedValueOnce(new Error("denied"));
  mount();
  clickCamera();
  expect(await screen.findByRole("alert")).toHaveTextContent("カメラ");
  expect(screen.getByLabelText("画像を選択")).toBeEnabled();
});

it("タッチ操作主体の環境は背面カメラのネイティブ入力を使う", () => {
  window.matchMedia = jest.fn(() => ({
    matches: false,
  })) as unknown as typeof window.matchMedia;
  mount();
  clickCamera();
  expect(request).not.toHaveBeenCalled();
  expect(screen.getByLabelText("レシートを撮る")).toHaveAttribute(
    "capture",
    "environment",
  );
});

it("ページが非表示になると再描画を待たずに停止する", async () => {
  mount();
  clickCamera();
  await preview();
  jest.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    expect(stop).toHaveBeenCalledTimes(1);
  });
  expect(screen.queryByLabelText("カメラの映像")).not.toBeInTheDocument();
  expect(onPhoto).not.toHaveBeenCalled();
});

it("静止画を取り込めない場合もカメラを閉じて送信しない", async () => {
  jest.mocked(captureFrame).mockImplementationOnce(() => {
    throw new Error("decode");
  });
  mount();
  clickCamera();
  fireEvent.loadedData(await preview());
  fireEvent.click(screen.getByRole("button", { name: "撮影して読み取る" }));
  expect(screen.getByRole("alert")).toHaveTextContent("カメラ");
  expect(stop).toHaveBeenCalledTimes(1);
  expect(onPhoto).not.toHaveBeenCalled();
});
