/** @jest-environment node */
import { authenticate } from "../authenticate";
import { expectApiError } from "./testUtils";

const KEY = `drk_${"A".repeat(43)}`;

const rejects = async (promise: Promise<unknown>, code: string) => {
  await expect(promise).rejects.toMatchObject({ status: 401, code });
};

describe("authenticate", () => {
  it("Bearer キーから解決した uid と権限を返す", async () => {
    const resolveKey = jest
      .fn()
      .mockResolvedValue({ uid: "u1", readOnly: false, keyHash: "hash-1" });
    await expect(authenticate(`Bearer ${KEY}`, resolveKey)).resolves.toEqual({
      uid: "u1",
      readOnly: false,
      keyHash: "hash-1",
    });
    expect(resolveKey).toHaveBeenCalledWith(KEY);
  });

  it.each([undefined, "", "Basic abc", "Bearer"])(
    "ヘッダ %p は resolveKey を呼ばずに 401",
    async (header) => {
      const resolveKey = jest.fn();
      await rejects(authenticate(header, resolveKey), "unauthorized");
      expect(resolveKey).not.toHaveBeenCalled();
    },
  );

  it("キーが未登録（null）なら 401", async () => {
    const resolveKey = jest.fn().mockResolvedValue(null);
    await rejects(authenticate(`Bearer ${KEY}`, resolveKey), "unauthorized");
  });

  it("resolveKey の失敗（Firestore エラーなど）は 401 に変換せず伝播する", async () => {
    const resolveKey = jest.fn().mockRejectedValue(new Error("firestore down"));
    await expect(authenticate(`Bearer ${KEY}`, resolveKey)).rejects.toThrow(
      "firestore down",
    );
  });

  it("エラーは ApiError（401 unauthorized）", async () => {
    try {
      await authenticate(undefined, jest.fn());
    } catch (error) {
      expectApiError(
        () => {
          throw error;
        },
        401,
        "unauthorized",
      );
      return;
    }
    throw new Error("投げられなかった");
  });
});
