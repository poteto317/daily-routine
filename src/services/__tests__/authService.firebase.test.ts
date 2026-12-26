import {
  createUserWithEmailAndPassword,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from "firebase/auth";
import texts from "../locales/ja.json";

jest.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: jest.fn(),
  signInAnonymously: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  signOut: jest.fn(),
}));

jest.mock("@/lib/firebase", () => ({
  getAuthInstance: jest.fn(() => ({})),
  isFirebaseConfigured: true,
}));

describe("authService firebase integration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("Firebase経由でメールログインできる", async () => {
    const mod = await import("../authService");
    (signInWithEmailAndPassword as jest.Mock).mockResolvedValueOnce({});

    await mod.signInWithEmail("user@example.com", "pass1234");
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(
      expect.anything(),
      "user@example.com",
      "pass1234",
    );
  });

  it("Firebase経由でサインアップできる", async () => {
    const mod = await import("../authService");
    (createUserWithEmailAndPassword as jest.Mock).mockResolvedValueOnce({});

    await mod.signUpWithEmail("new@example.com", "pass1234");
    expect(createUserWithEmailAndPassword).toHaveBeenCalledWith(
      expect.anything(),
      "new@example.com",
      "pass1234",
    );
  });

  it("通常のログインと登録は失敗しても別の認証操作に切り替えない", async () => {
    const mod = await import("../authService");
    const failure = Object.assign(new Error("failed"), {
      code: "auth/invalid-credential",
    });
    jest.mocked(signInWithEmailAndPassword).mockRejectedValueOnce(failure);
    await expect(
      mod.signInWithEmail("user@example.com", "pass1234"),
    ).rejects.toBe(failure);
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
    jest.mocked(createUserWithEmailAndPassword).mockRejectedValueOnce(failure);
    await expect(
      mod.signUpWithEmail("user@example.com", "pass1234"),
    ).rejects.toBe(failure);
    expect(signInWithEmailAndPassword).toHaveBeenCalledTimes(1);
    expect(createUserWithEmailAndPassword).toHaveBeenCalledTimes(1);
  });

  it("Firebase経由でログアウトできる", async () => {
    const mod = await import("../authService");
    (firebaseSignOut as jest.Mock).mockResolvedValueOnce(undefined);

    await mod.signOutUser();
    expect(firebaseSignOut).toHaveBeenCalled();
  });

  it("ログアウトが終わる前に、前回のユーザーの記録を消す", async () => {
    const mod = await import("../authService");
    localStorage.setItem("last-signed-in-uid", "user-1");
    let recordAtSignOut: string | null = "未確認";
    (firebaseSignOut as jest.Mock).mockImplementationOnce(async () => {
      recordAtSignOut = localStorage.getItem("last-signed-in-uid");
    });

    await mod.signOutUser();
    expect(recordAtSignOut).toBeNull();
  });

  it("Firebase経由で匿名ログインできる", async () => {
    const mod = await import("../authService");
    (signInAnonymously as jest.Mock).mockResolvedValueOnce({});

    await mod.signInAnonymousUser();
    expect(signInAnonymously).toHaveBeenCalled();
  });

  it("テストアカウントのログインは Firebase を呼ばずに失敗する", async () => {
    const mod = await import("../authService");

    await expect(mod.signInAsTestUser()).rejects.toThrow(
      texts.authService.testAccountLocalOnly,
    );
    expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it("ログアウトは Firebase のサインアウトより先に現在のユーザー ID を解除する", async () => {
    const mod = await import("../authService");
    const core = await import("@/lib/storage/core");
    core.setCurrentUserId("user-1");
    let userIdAtSignOut: string | null | undefined;
    (firebaseSignOut as jest.Mock).mockImplementationOnce(async () => {
      userIdAtSignOut = core.getCurrentUserId();
    });

    await mod.signOutUser();

    expect(userIdAtSignOut).toBeNull();
  });

  it("subscribeLocalAuthUser でスナップショット変更を購読できる", async () => {
    const mod = await import("../authService");
    const listener = jest.fn();
    const unsubscribe = mod.subscribeLocalAuthUser(listener);
    expect(typeof unsubscribe).toBe("function");
    unsubscribe();
  });
});
