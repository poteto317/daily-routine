import { refreshDocumentCache } from "../documentCache";

const originalFetch = global.fetch;
const fetchMock = jest.fn();
const put = jest.fn();
const open = jest.fn();

const setCaches = (value: unknown) =>
  Object.defineProperty(globalThis, "caches", { configurable: true, value });

/** signal が中止されるまで終わらない通信 */
const hangUntilAborted = (_url: string, init: RequestInit) =>
  new Promise((_resolve, reject) => {
    init.signal!.addEventListener("abort", () => reject(init.signal!.reason));
  });

beforeEach(() => {
  jest.resetAllMocks();
  global.fetch = fetchMock;
  open.mockResolvedValue({ put });
  put.mockResolvedValue(undefined);
  setCaches({ open });
});

afterEach(() => {
  jest.useRealTimers();
  global.fetch = originalFetch;
  Reflect.deleteProperty(globalThis, "caches");
});

describe("refreshDocumentCache", () => {
  const copy = { copied: true };
  const page = (overrides = {}) => ({
    ok: true,
    clone: () => copy,
    text: async () => "<html>",
    ...overrides,
  });

  it("取り直した HTML を、Service Worker が使うキャッシュへ入れる", async () => {
    fetchMock.mockResolvedValue(page());

    await expect(refreshDocumentCache()).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "/",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(open).toHaveBeenCalledWith("document-cache");
    expect(put).toHaveBeenCalledWith("/", copy);
  });

  it.each([
    ["失敗の応答", page({ ok: false })],
    [
      "途中で切れた HTML",
      page({
        text: async () => {
          throw new TypeError("network error");
        },
      }),
    ],
  ])("%s は保存せず false にする", async (_name, response) => {
    fetchMock.mockResolvedValue(response);
    await expect(refreshDocumentCache()).resolves.toBe(false);
    expect(put).not.toHaveBeenCalled();
  });

  it("応答が無ければ 10 秒で打ち切って false にする", async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(hangUntilAborted);
    const result = refreshDocumentCache();
    await jest.advanceTimersByTimeAsync(10_000);
    await expect(result).resolves.toBe(false);
  });

  it("キャッシュへの保存だけが失敗したら true にする", async () => {
    fetchMock.mockResolvedValue(page());
    put.mockRejectedValue(new DOMException("full", "QuotaExceededError"));
    await expect(refreshDocumentCache()).resolves.toBe(true);
  });

  it("キャッシュを使えない環境でも true にする", async () => {
    setCaches(undefined);
    fetchMock.mockResolvedValue(page());
    await expect(refreshDocumentCache()).resolves.toBe(true);
  });
});
