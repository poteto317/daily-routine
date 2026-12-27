import { hangUntilAborted } from "./pendingRequest";
import { fetchLatestVersion } from "../versionApi";

const originalFetch = global.fetch;
const fetchMock = jest.fn();

/** signal が中止されるまで終わらない通信 */

beforeEach(() => {
  jest.resetAllMocks();
  global.fetch = fetchMock;
});

afterEach(() => {
  jest.useRealTimers();
  global.fetch = originalFetch;
});

describe("fetchLatestVersion", () => {
  it("ブラウザのキャッシュを使わずに、公開中の版を取得する", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ version: "v2" }),
    });

    await expect(fetchLatestVersion()).resolves.toBe("v2");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/version",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it.each([
    ["失敗の応答", { ok: false, json: async () => ({ version: "v2" }) }],
    ["空の版", { ok: true, json: async () => ({ version: "" }) }],
    ["空白だけの版", { ok: true, json: async () => ({ version: "  " }) }],
    ["文字列でない版", { ok: true, json: async () => ({ version: 2 }) }],
    ["null の本文", { ok: true, json: async () => null }],
    [
      "JSON でない本文",
      {
        ok: true,
        json: async () => {
          throw new SyntaxError("not json");
        },
      },
    ],
  ])("%s は null にする", async (_name, response) => {
    fetchMock.mockResolvedValue(response);
    await expect(fetchLatestVersion()).resolves.toBeNull();
  });

  it("通信できなければ null にする", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(fetchLatestVersion()).resolves.toBeNull();
  });

  it("応答が無ければ 10 秒で打ち切る", async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(hangUntilAborted);
    const result = fetchLatestVersion();
    await jest.advanceTimersByTimeAsync(10_000);
    await expect(result).resolves.toBeNull();
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  });

  it("応答の本文が届かない場合も 10 秒で打ち切る", async () => {
    jest.useFakeTimers();
    const json = jest.fn(() => new Promise(() => {}));
    fetchMock.mockResolvedValue({ ok: true, json });
    const result = fetchLatestVersion();
    await jest.advanceTimersByTimeAsync(10_000);
    expect(json).toHaveBeenCalledTimes(1);
    await expect(result).resolves.toBeNull();
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  });
});
