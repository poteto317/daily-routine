import { fireEvent, render, screen } from "@testing-library/react";
import texts from "../locales/ja.json";

let mockIsFirebaseConfigured = true;
let mockIsLocalAuthEnabled = false;
const mockHandleTestLogin = jest.fn();

jest.mock("@/components", () => ({
  CardPanel: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

jest.mock("@/features/auth/storage", () => ({
  get isLocalAuthEnabled() {
    return mockIsLocalAuthEnabled;
  },
}));

jest.mock("@/lib/firebase", () => ({
  get isFirebaseConfigured() {
    return mockIsFirebaseConfigured;
  },
}));

jest.mock("../useLoginPageState", () => ({
  useLoginPageState: jest.fn(() => ({
    email: "user@example.com",
    password: "secret123",
    error: null,
    loading: false,
    isSignUp: false,
    handleSubmit: jest.fn(),
    handleEmailChange: jest.fn(),
    handlePasswordChange: jest.fn(),
    handleAnonymousLogin: jest.fn(),
    handleTestLogin: () => mockHandleTestLogin(),
    toggleMode: jest.fn(),
  })),
}));

import { LoginPage } from "../LoginPage";

const expectNoTestLogin = () => {
  expect(
    screen.queryByRole("button", { name: "テストアカウントでログイン" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText(texts.loginPage.testAccountHint),
  ).not.toBeInTheDocument();
};

describe("LoginPage", () => {
  beforeEach(() => {
    mockIsFirebaseConfigured = true;
    mockIsLocalAuthEnabled = false;
    mockHandleTestLogin.mockClear();
  });

  it("ローカル擬似認証では、ローカルモード案内とテストアカウントを表示し、どのログイン操作も可能にする", () => {
    mockIsFirebaseConfigured = false;
    mockIsLocalAuthEnabled = true;

    render(<LoginPage />);

    expect(
      screen.getByText("ローカルモードでログインできます"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ログイン" })).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "匿名でログイン" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "テストアカウントでログイン" }),
    ).toBeEnabled();
    expect(
      screen.getByText(texts.loginPage.testAccountHint),
    ).toBeInTheDocument();
  });

  it("テストアカウントのボタンを押すと、テストログインを 1 回呼ぶ", () => {
    mockIsFirebaseConfigured = false;
    mockIsLocalAuthEnabled = true;

    render(<LoginPage />);
    fireEvent.click(
      screen.getByRole("button", { name: "テストアカウントでログイン" }),
    );

    expect(mockHandleTestLogin).toHaveBeenCalledTimes(1);
  });

  it("Firebase 未設定かつローカル認証無効時は、設定警告を表示してログイン操作を無効化し、テストアカウントは出さない", () => {
    mockIsFirebaseConfigured = false;

    render(<LoginPage />);

    expect(screen.getByText("Firebase 設定が未完了です")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ログイン" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "匿名でログイン" }),
    ).toBeDisabled();
    expectNoTestLogin();
  });

  it.each([
    { label: "無効", localAuthEnabled: false },
    { label: "有効", localAuthEnabled: true },
  ])(
    "Firebase 設定済みなら、ローカル認証のフラグが$labelでもローカルモード案内とテストアカウントを出さない",
    ({ localAuthEnabled }) => {
      mockIsLocalAuthEnabled = localAuthEnabled;

      render(<LoginPage />);

      expect(
        screen.queryByText("ローカルモードでログインできます"),
      ).not.toBeInTheDocument();
      expectNoTestLogin();
      expect(screen.getByRole("button", { name: "ログイン" })).toBeEnabled();
      expect(
        screen.getByRole("button", { name: "匿名でログイン" }),
      ).toBeEnabled();
    },
  );
});
