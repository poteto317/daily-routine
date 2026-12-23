import {
  deleteApiKeyHashes,
  listApiKeyHashes,
  replaceApiKeyHash,
} from "../apiKeyRepository";
import { API_KEY_TTL_MS } from "../apiKeyTtl";

const mockTransaction = { set: jest.fn(), delete: jest.fn() };
const mockCommit = jest.fn();
const mockGetDocs = jest.fn();
const FIXED_NOW = 1_700_000_000_000;

jest.mock("@/lib/firebaseFirestore", () => ({
  getFirestoreInstance: () => ({ kind: "firestore" }),
}));
jest.mock("firebase/firestore", () => ({
  collection: (_db: unknown, name: string) => ({ collection: name }),
  doc: (_db: unknown, collectionName: string, id: string) => ({
    path: `${collectionName}/${id}`,
  }),
  query: (target: unknown, constraint: unknown) => ({ target, constraint }),
  where: (field: string, op: string, value: string) => ({ field, op, value }),
  getDocsFromServer: (q: unknown) => mockGetDocs(q),
  serverTimestamp: () => "SERVER_TS",
  Timestamp: {
    fromMillis: (ms: number) => ({ kind: "Timestamp", ms }),
  },
  runTransaction: async (
    _db: unknown,
    update: (transaction: unknown) => Promise<void>,
  ) => {
    await update(mockTransaction);
    await mockCommit();
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockCommit.mockResolvedValue(undefined);
});

describe("listApiKeyHashes", () => {
  it("自分の uid で絞り込み、ドキュメント ID（ハッシュ）の一覧を返す", async () => {
    mockGetDocs.mockResolvedValue({ docs: [{ id: "h1" }, { id: "h2" }] });

    await expect(listApiKeyHashes("user-1")).resolves.toEqual(["h1", "h2"]);

    expect(mockGetDocs).toHaveBeenCalledWith({
      target: { collection: "apiKeys" },
      constraint: { field: "uid", op: "==", value: "user-1" },
    });
  });

  it("キーが無ければ空配列", async () => {
    mockGetDocs.mockResolvedValue({ docs: [] });
    await expect(listApiKeyHashes("user-1")).resolves.toEqual([]);
  });
});

describe("replaceApiKeyHash", () => {
  it("新しいハッシュの作成と旧ハッシュの削除を 1 回のトランザクションでコミットする", async () => {
    jest.spyOn(Date, "now").mockReturnValue(FIXED_NOW);
    await replaceApiKeyHash("user-1", "hash-new", ["old-1", "old-2"], false);

    expect(mockTransaction.set).toHaveBeenCalledTimes(1);
    expect(mockTransaction.set).toHaveBeenCalledWith(
      { path: "apiKeys/hash-new" },
      {
        uid: "user-1",
        createdAt: "SERVER_TS",
        expiresAt: { kind: "Timestamp", ms: FIXED_NOW + API_KEY_TTL_MS },
      },
    );
    jest.restoreAllMocks();
    expect(mockTransaction.delete).toHaveBeenCalledTimes(2);
    expect(mockTransaction.delete).toHaveBeenCalledWith({
      path: "apiKeys/old-1",
    });
    expect(mockTransaction.delete).toHaveBeenCalledWith({
      path: "apiKeys/old-2",
    });
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it("読み取り専用なら scope: read を保存する", async () => {
    await replaceApiKeyHash("user-1", "hash-new", [], true);
    expect(mockTransaction.set).toHaveBeenCalledWith(
      { path: "apiKeys/hash-new" },
      expect.objectContaining({ scope: "read" }),
    );
  });

  it("旧ハッシュが無ければ作成のみ", async () => {
    await replaceApiKeyHash("user-1", "hash-new", [], false);
    expect(mockTransaction.set).toHaveBeenCalledTimes(1);
    expect(mockTransaction.delete).not.toHaveBeenCalled();
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it("コミットに失敗したらエラーを伝播する", async () => {
    mockCommit.mockRejectedValue(new Error("permission-denied"));
    await expect(
      replaceApiKeyHash("user-1", "hash-new", ["old-1"], false),
    ).rejects.toThrow("permission-denied");
  });
});

describe("deleteApiKeyHashes", () => {
  it("すべてのハッシュを 1 回のトランザクションで削除する", async () => {
    await deleteApiKeyHashes(["h1", "h2", "h3"]);

    expect(mockTransaction.delete).toHaveBeenCalledTimes(3);
    expect(mockTransaction.set).not.toHaveBeenCalled();
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it("コミットに失敗したらエラーを伝播する", async () => {
    mockCommit.mockRejectedValue(new Error("unavailable"));
    await expect(deleteApiKeyHashes(["h1"])).rejects.toThrow("unavailable");
  });
});
