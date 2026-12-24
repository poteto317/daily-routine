import { checkLoginRuntime, checkLoginMode } from "./loginCases";
import {
  createAnonymousLoginHandler,
  createLoginModeToggleHandler,
  createLoginSubmitHandler,
  createTestLoginHandler,
  runLoginPageAction,
} from "../loginPageStateActions";

jest.mock("../authErrorMessage", () => ({
  AUTH_ERROR_MESSAGES: {
    testLoginFailed: "テストログインに失敗しました",
    anonymousLoginFailed: "匿名ログインに失敗しました",
  },
  getAuthErrorMessage: jest.fn(() => "認証に失敗しました"),
}));
import { getAuthErrorMessage } from "../authErrorMessage";

describe("loginPageStateActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  checkLoginRuntime({ runLoginPageAction });

  it("submit handler が mode に応じて signIn/signUp を呼ぶ", async () => {
    const preventDefault = jest.fn();
    const signIn = jest.fn().mockResolvedValue(undefined);
    const signUp = jest.fn().mockResolvedValue(undefined);

    await createLoginSubmitHandler({
      isSignUp: false,
      email: "user@example.com",
      password: "secret123",
      signIn,
      signUp,
      setError: jest.fn(),
      setLoading: jest.fn(),
    })({ preventDefault } as never);

    expect(preventDefault).toHaveBeenCalled();
    expect(signIn).toHaveBeenCalledWith("user@example.com", "secret123");

    await createLoginSubmitHandler({
      isSignUp: true,
      email: "user@example.com",
      password: "secret123",
      signIn,
      signUp,
      setError: jest.fn(),
      setLoading: jest.fn(),
    })({ preventDefault } as never);

    expect(signUp).toHaveBeenCalledWith("user@example.com", "secret123");
  });

  it("submit handler が認証エラー文言を使う", async () => {
    await createLoginSubmitHandler({
      isSignUp: false,
      email: "user@example.com",
      password: "secret123",
      signIn: jest.fn().mockRejectedValue({ code: "auth/invalid-email" }),
      signUp: jest.fn(),
      setError: jest.fn(),
      setLoading: jest.fn(),
    })({ preventDefault: jest.fn() } as never);

    expect(getAuthErrorMessage).toHaveBeenCalled();
  });

  it("テストログインと匿名ログイン handler が専用エラーを使う", async () => {
    const testLogError = jest.fn();
    const anonymousLogError = jest.fn();
    const setError = jest.fn();
    const setLoading = jest.fn();

    await createTestLoginHandler({
      signInAsTestUser: jest.fn().mockRejectedValue(new Error("failed")),
      setError,
      setLoading,
      logError: testLogError,
    })();

    expect(setError).toHaveBeenCalledWith("テストログインに失敗しました");
    expect(testLogError).toHaveBeenCalled();

    setError.mockClear();

    await createAnonymousLoginHandler({
      signInAnonymous: jest.fn().mockRejectedValue(new Error("failed")),
      setError,
      setLoading,
      logError: anonymousLogError,
    })();

    expect(setError).toHaveBeenCalledWith("匿名ログインに失敗しました");
    expect(anonymousLogError).toHaveBeenCalled();
  });

  checkLoginMode({ createLoginModeToggleHandler });
});
