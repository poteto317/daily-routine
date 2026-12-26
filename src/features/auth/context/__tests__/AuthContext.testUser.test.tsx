import texts from "@/services/locales/ja.json";
import {
  mockCreateUserWithEmailAndPassword,
  mockSignInWithEmailAndPassword,
  renderUseAuthHook,
  setupAuthTestDefaults,
  withMockAuthInstance,
} from "./AuthContext.test-setup";

describe("AuthContext signInAsTestUser", () => {
  beforeEach(() => {
    setupAuthTestDefaults();
  });

  it("Firebase 設定時は、Firebase を呼ばずにエラーを呼び出し元へ返す", async () => {
    withMockAuthInstance();

    const { result } = renderUseAuthHook();

    await expect(result.current.signInAsTestUser()).rejects.toThrow(
      texts.authService.testAccountLocalOnly,
    );
    expect(mockSignInWithEmailAndPassword).not.toHaveBeenCalled();
    expect(mockCreateUserWithEmailAndPassword).not.toHaveBeenCalled();
  });
});
