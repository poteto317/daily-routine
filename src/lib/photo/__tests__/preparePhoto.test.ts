import { UnreadablePhotoError } from "@/lib/photo/unreadablePhotoError";
import { preparePhoto, captureFrame } from "@/lib/photo/preparePhoto";

const context = { fillStyle: "", fillRect: jest.fn(), drawImage: jest.fn() };
const close = jest.fn();
const createImageBitmapMock = jest.fn();
let getContext: jest.SpyInstance;
let toDataURL: jest.SpyInstance;

const photo = (size = 10, valid = true) => {
  const file = new File(["x"], "photo.png", { type: "image/png" });
  Object.defineProperty(file, "size", { value: size });
  const header = Buffer.from(
    valid
      ? "89504e470d0a1a0a0000000d494844520000001000000010080600000000000000"
      : "",
    "hex",
  );
  Object.defineProperty(file, "slice", {
    value: () => ({
      arrayBuffer: async () => new Uint8Array(header).buffer,
    }),
  });
  return file;
};
const { signal } = new AbortController();
const bitmap = (width: number, height: number) => ({ width, height, close });
const drawnSize = () => context.drawImage.mock.calls[0].slice(1);

beforeEach(() => {
  jest.clearAllMocks();
  createImageBitmapMock.mockResolvedValue(bitmap(4000, 3000));
  globalThis.createImageBitmap = createImageBitmapMock;
  getContext = jest
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(context as unknown as CanvasRenderingContext2D);
  toDataURL = jest
    .spyOn(HTMLCanvasElement.prototype, "toDataURL")
    .mockReturnValue("data:image/jpeg;base64,QUJD");
});

afterEach(() => jest.restoreAllMocks());

it("カメラの静止画は映像本来の寸法で縮小し、フレーム未取得時は送らない", () => {
  const video = document.createElement("video");
  expect(() => captureFrame(video)).toThrow(UnreadablePhotoError);
  Object.defineProperties(video, {
    videoWidth: { value: 1920 },
    videoHeight: { value: 1080 },
  });
  expect(captureFrame(video)).toBe("QUJD");
  expect(drawnSize()).toEqual([0, 0, 1568, 882]);
});

it("長辺を1568pxに縮小した品質0.85のJPEGのbase64を返し、bitmapを閉じる", async () => {
  await expect(preparePhoto(photo(), signal)).resolves.toBe("QUJD");
  expect(drawnSize()).toEqual([0, 0, 1568, 1176]);
  expect(toDataURL).toHaveBeenCalledWith("image/jpeg", 0.85);
  expect(close).toHaveBeenCalledTimes(1);
});

it("縦長の画像も長辺を基準に縮小する", async () => {
  createImageBitmapMock.mockResolvedValue(bitmap(1000, 3136));
  await preparePhoto(photo(), signal);
  expect(drawnSize()).toEqual([0, 0, 500, 1568]);
});

it("小さい画像は拡大しない", async () => {
  createImageBitmapMock.mockResolvedValue(bitmap(800, 600));
  await preparePhoto(photo(), signal);
  expect(drawnSize()).toEqual([0, 0, 800, 600]);
});

it("20MBちょうどは受け付け、超えると読み込まずに失敗する", async () => {
  await expect(preparePhoto(photo(20 * 1024 * 1024), signal)).resolves.toBe(
    "QUJD",
  );
  createImageBitmapMock.mockClear();
  await expect(
    preparePhoto(photo(20 * 1024 * 1024 + 1), signal),
  ).rejects.toBeInstanceOf(UnreadablePhotoError);
  expect(createImageBitmapMock).not.toHaveBeenCalled();
});

it("寸法の分からない写真は展開しない", async () => {
  await expect(preparePhoto(photo(5, false), signal)).rejects.toBeInstanceOf(
    UnreadablePhotoError,
  );
  expect(createImageBitmapMock).not.toHaveBeenCalled();
});

it("読み込めない画像は失敗する", async () => {
  createImageBitmapMock.mockRejectedValue(new Error("decode"));
  await expect(preparePhoto(photo(), signal)).rejects.toBeInstanceOf(
    UnreadablePhotoError,
  );
});

it("canvasが使えなければ失敗し、bitmapは閉じる", async () => {
  getContext.mockReturnValue(null);
  await expect(preparePhoto(photo(), signal)).rejects.toBeInstanceOf(
    UnreadablePhotoError,
  );
  expect(close).toHaveBeenCalledTimes(1);
});

it("JPEGを書き出せなければ失敗する", async () => {
  toDataURL.mockReturnValue("data:,");
  await expect(preparePhoto(photo(), signal)).rejects.toBeInstanceOf(
    UnreadablePhotoError,
  );
});

it("再エンコード後が2MBを超えると失敗する", async () => {
  const limit = 2 * 1024 * 1024;
  const dataUrl = (bytes: number) =>
    `data:image/jpeg;base64,${Buffer.alloc(bytes).toString("base64")}`;
  toDataURL.mockReturnValue(dataUrl(limit));
  await expect(preparePhoto(photo(), signal)).resolves.toBeTruthy();
  toDataURL.mockReturnValue(dataUrl(limit + 1));
  await expect(preparePhoto(photo(), signal)).rejects.toBeInstanceOf(
    UnreadablePhotoError,
  );
});

it("読み込みが終わらなければ30秒で失敗し、後から届いたbitmapは閉じる", async () => {
  jest.useFakeTimers();
  try {
    let finish!: (value: unknown) => void;
    createImageBitmapMock.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const result = expect(preparePhoto(photo(), signal)).rejects.toBeInstanceOf(
      UnreadablePhotoError,
    );
    await jest.advanceTimersByTimeAsync(30_000);
    await result;
    finish(bitmap(10, 10));
    await jest.advanceTimersByTimeAsync(0);
    expect(close).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it("読み込みの間に中止されたら、描き直さずに bitmap を閉じ、中止の理由で失敗する", async () => {
  const controller = new AbortController();
  let finish!: (value: unknown) => void;
  createImageBitmapMock.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const result = preparePhoto(photo(), controller.signal);
  await new Promise((resolve) => setTimeout(resolve, 0));
  controller.abort();
  finish(bitmap(10, 10));

  await expect(result).rejects.toBe(controller.signal.reason);
  expect(context.drawImage).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledTimes(1);
});
