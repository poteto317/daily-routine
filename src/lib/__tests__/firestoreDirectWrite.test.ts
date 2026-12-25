import { runTransaction } from "firebase/firestore";
import {
  isPermissionDenied,
  readDirectly,
  writeDirectly,
} from "../firestoreDirectWrite";

jest.mock("firebase/firestore", () => ({ runTransaction: jest.fn() }));
jest.mock("@/lib/firebaseFirestore", () => ({
  getFirestoreInstance: () => "firestore",
}));

const mockRunTransaction = runTransaction as jest.Mock;

describe("writeDirectly", () => {
  const commit = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockRunTransaction.mockImplementation(async (_db, update) => {
      await update("transaction");
      commit();
    });
  });

  it("試行 1 回のトランザクションで書く", async () => {
    const update = jest.fn();

    await writeDirectly(update);

    expect(update).toHaveBeenCalledWith("transaction");
    expect(mockRunTransaction).toHaveBeenCalledWith(
      "firestore",
      expect.any(Function),
      { maxAttempts: 1 },
    );
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("update の間に中止されたら、確定せずに中止の理由で失敗する", async () => {
    const controller = new AbortController();
    const reason = new Error("時間切れ");

    await expect(
      writeDirectly(async () => controller.abort(reason), controller.signal),
    ).rejects.toBe(reason);
    expect(commit).not.toHaveBeenCalled();
  });
});

describe("readDirectly", () => {
  it("トランザクションで読んだ文書を返す", async () => {
    const get = jest.fn().mockResolvedValue("document");
    mockRunTransaction.mockImplementation((_db, update) => update({ get }));

    await expect(readDirectly("ref" as never)).resolves.toBe("document");
    expect(get).toHaveBeenCalledWith("ref");
  });
});

describe("isPermissionDenied", () => {
  it.each([
    [{ code: "permission-denied" }, true],
    [{ code: "unavailable" }, false],
    [new Error("permission-denied"), false],
    [null, false],
  ])("%p → %p", (error, expected) => {
    expect(isPermissionDenied(error)).toBe(expected);
  });
});
