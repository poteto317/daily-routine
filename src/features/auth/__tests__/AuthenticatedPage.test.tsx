import { render } from "@testing-library/react";
import { AuthGuard } from "@/components/AuthGuard";
import { LoginPage } from "@/features/auth/login/LoginPage";

const mockUseAuth = jest.fn();

jest.mock("../context/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

jest.mock("@/components/AuthGuard", () => ({
  AuthGuard: jest.fn(({ children }) => children),
}));

import { AuthenticatedPage } from "../AuthenticatedPage";

describe("AuthenticatedPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("認証状態と LoginPage を AuthGuard へ渡す", () => {
    const user = { uid: "user-1" };
    mockUseAuth.mockReturnValue({ user, loading: false });

    render(
      <AuthenticatedPage>
        <p>protected</p>
      </AuthenticatedPage>,
    );

    const props = (AuthGuard as unknown as jest.Mock).mock.calls[0][0];
    expect(props.user).toBe(user);
    expect(props.loading).toBe(false);
    expect(props.LoginPage).toBe(LoginPage);
  });

  it("読み込み中の loading と前回のユーザーを AuthGuard へ渡す", () => {
    mockUseAuth.mockReturnValue({
      user: null,
      loading: true,
      provisionalUid: "user-1",
    });

    render(
      <AuthenticatedPage>
        <p>protected</p>
      </AuthenticatedPage>,
    );

    const props = (AuthGuard as unknown as jest.Mock).mock.calls[0][0];
    expect(props.loading).toBe(true);
    expect(props.user).toBeNull();
    expect(props.provisionalUid).toBe("user-1");
  });
});
