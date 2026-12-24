import {
  ApiKeyOutcomeUnknownError,
  hasApiKey,
  issueApiKey,
  revokeApiKeys,
} from "../apiKeyService";
import { TimeoutError } from "@/lib/withTimeout";
import * as repository from "../apiKeyRepository";
import * as generator from "../apiKeyGenerator";

jest.mock("@/lib/firebase", () => ({
  getSignedInUser: jest.fn().mockResolvedValue({ uid: "user-1" }),
}));
jest.mock("@/lib/firestoreDirectWrite", () => ({
  isPermissionDenied: (error: { code?: string }) =>
    error.code === "permission-denied",
}));
jest.mock("../apiKeyRepository");
jest.mock("../apiKeyGenerator");

const mockedRepository = jest.mocked(repository);
const mockedGenerator = jest.mocked(generator);

const denied = Object.assign(new Error("denied"), {
  code: "permission-denied",
});
const disconnected = Object.assign(new Error("offline"), {
  code: "unavailable",
});

beforeEach(() => {
  jest.clearAllMocks();
  mockedGenerator.generateApiKey.mockReturnValue("drk_new");
  mockedGenerator.hashApiKey.mockResolvedValue("hash-new");
  mockedRepository.listApiKeyHashes.mockResolvedValue([]);
  mockedRepository.replaceApiKeyHash.mockResolvedValue(undefined);
  mockedRepository.deleteApiKeyHashes.mockResolvedValue(undefined);
});

describe("issueApiKey", () => {
  it("旧キーが無ければ、新しいハッシュだけを保存して平文キーを返す", async () => {
    await expect(issueApiKey(false)).resolves.toBe("drk_new");
    expect(mockedRepository.replaceApiKeyHash).toHaveBeenCalledWith(
      "user-1",
      "hash-new",
      [],
      false,
    );
  });

  it("旧キーがあれば、新キーの保存と旧キーの削除を同じ呼び出しで行う（原子的）", async () => {
    mockedRepository.listApiKeyHashes.mockResolvedValue(["hash-old"]);

    await issueApiKey(false);

    expect(mockedRepository.replaceApiKeyHash).toHaveBeenCalledTimes(1);
    expect(mockedRepository.replaceApiKeyHash).toHaveBeenCalledWith(
      "user-1",
      "hash-new",
      ["hash-old"],
      false,
    );
    expect(mockedRepository.deleteApiKeyHashes).not.toHaveBeenCalled();
  });

  it("入れ替えに失敗したらエラーを伝播し、平文キーは返さない", async () => {
    mockedRepository.listApiKeyHashes.mockResolvedValue(["hash-old"]);
    mockedRepository.replaceApiKeyHash.mockRejectedValue(denied);

    await expect(issueApiKey(false)).rejects.toBe(denied);
  });

  it("読み取り専用の指定は保存処理まで渡す", async () => {
    await issueApiKey(true);
    expect(mockedRepository.replaceApiKeyHash).toHaveBeenCalledWith(
      "user-1",
      "hash-new",
      [],
      true,
    );
  });

  it("生成したキーをハッシュ化する", async () => {
    await issueApiKey(false);
    expect(mockedGenerator.hashApiKey).toHaveBeenCalledWith("drk_new");
  });
});

describe("revokeApiKeys", () => {
  it("自分の全キーを削除する", async () => {
    mockedRepository.listApiKeyHashes.mockResolvedValue(["h1", "h2"]);
    await revokeApiKeys();
    expect(mockedRepository.deleteApiKeyHashes).toHaveBeenCalledWith([
      "h1",
      "h2",
    ]);
  });
});

describe("hasApiKey", () => {
  it("キーが 1 件以上あれば true", async () => {
    mockedRepository.listApiKeyHashes.mockResolvedValue(["h1"]);
    await expect(hasApiKey()).resolves.toBe(true);
    mockedRepository.listApiKeyHashes.mockResolvedValue([]);
    await expect(hasApiKey()).resolves.toBe(false);
  });
});

describe("書き込みの応答が失われたとき", () => {
  it("発行は、一覧に新しいキーがあれば成功にする", async () => {
    mockedRepository.listApiKeyHashes
      .mockResolvedValueOnce(["hash-old"])
      .mockResolvedValueOnce(["hash-new"]);
    mockedRepository.replaceApiKeyHash.mockRejectedValue(disconnected);

    await expect(issueApiKey(false)).resolves.toBe("drk_new");
  });

  it("失効は、一覧が空なら成功にする", async () => {
    mockedRepository.listApiKeyHashes
      .mockResolvedValueOnce(["h1"])
      .mockResolvedValueOnce([]);
    mockedRepository.deleteApiKeyHashes.mockRejectedValue(disconnected);

    await expect(revokeApiKeys()).resolves.toBeUndefined();
  });

  it("一覧に反映されていなくても、後から届き得るので結果不明にする", async () => {
    mockedRepository.listApiKeyHashes.mockResolvedValue(["hash-old"]);
    mockedRepository.replaceApiKeyHash.mockRejectedValue(disconnected);
    mockedRepository.deleteApiKeyHashes.mockRejectedValue(disconnected);

    await expect(issueApiKey(false)).rejects.toThrow(ApiKeyOutcomeUnknownError);
    await expect(revokeApiKeys()).rejects.toThrow(ApiKeyOutcomeUnknownError);
  });

  it("一覧の取り直しにも失敗したら結果不明にする", async () => {
    mockedRepository.listApiKeyHashes
      .mockResolvedValueOnce(["hash-old"])
      .mockRejectedValueOnce(disconnected);
    mockedRepository.replaceApiKeyHash.mockRejectedValue(disconnected);

    await expect(issueApiKey(false)).rejects.toThrow(ApiKeyOutcomeUnknownError);
  });

  it("書き込みの前に切れていれば、結果不明にせず元のエラーにする", async () => {
    mockedRepository.listApiKeyHashes.mockRejectedValue(disconnected);

    await expect(issueApiKey(false)).rejects.toBe(disconnected);
    await expect(revokeApiKeys()).rejects.toBe(disconnected);
  });
});

describe("応答が無いとき", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const settleAfter30s = async (operation: Promise<unknown>) => {
    const settled = operation.catch((error: unknown) => error);
    await jest.advanceTimersByTimeAsync(30_000);
    return settled;
  };

  it("一覧の途中なら時間切れの失敗にし、後から一覧が届いても書き込まない", async () => {
    let respond!: (hashes: string[]) => void;
    mockedRepository.listApiKeyHashes.mockReturnValue(
      new Promise((resolve) => {
        respond = resolve;
      }),
    );

    const error = await settleAfter30s(issueApiKey(false));
    respond(["hash-old"]);
    await jest.runAllTimersAsync();

    expect(error).toBeInstanceOf(TimeoutError);
    expect(mockedRepository.replaceApiKeyHash).not.toHaveBeenCalled();
  });

  it("書き込みの途中なら、発行も失効も結果不明にする", async () => {
    mockedRepository.replaceApiKeyHash.mockReturnValue(new Promise(() => {}));
    mockedRepository.deleteApiKeyHashes.mockReturnValue(new Promise(() => {}));

    expect(await settleAfter30s(issueApiKey(false))).toBeInstanceOf(
      ApiKeyOutcomeUnknownError,
    );
    expect(await settleAfter30s(revokeApiKeys())).toBeInstanceOf(
      ApiKeyOutcomeUnknownError,
    );
  });

  it("書込後の再照会中に時間切れになったら結果不明を返し、書き直さない", async () => {
    mockedRepository.listApiKeyHashes
      .mockResolvedValueOnce(["hash-old"])
      .mockReturnValueOnce(new Promise(() => {}));
    mockedRepository.replaceApiKeyHash.mockRejectedValueOnce(disconnected);
    expect(await settleAfter30s(issueApiKey(false))).toBeInstanceOf(
      ApiKeyOutcomeUnknownError,
    );
    expect(mockedRepository.listApiKeyHashes).toHaveBeenCalledTimes(2);
    expect(mockedRepository.replaceApiKeyHash).toHaveBeenCalledTimes(1);
  });

  it("有無の確認も 30 秒で失敗する", async () => {
    mockedRepository.listApiKeyHashes.mockReturnValue(new Promise(() => {}));

    expect(await settleAfter30s(hasApiKey())).toBeInstanceOf(TimeoutError);
  });
});
