import { act, render, screen } from "@testing-library/react";
import { RootErrorBoundary } from "@/components/RootErrorBoundary";
import { HOME_PAGE_TEXT } from "@/features/routine/pages/homePagePresentation";
import Home from "../page";

const mockLoadHome = jest.fn();
const mockAuth = jest.fn();
jest.mock("@/features/auth/context/useAuth", () => ({
  useAuth: () => mockAuth(),
}));
jest.mock("@/features/auth/login/LoginPage", () => ({
  LoginPage: () => <p>login</p>,
}));
jest.mock("../loadHome", () => ({
  warmHome: jest.fn(),
  loadHome: () => mockLoadHome(),
}));

beforeEach(() => {
  mockLoadHome.mockReset().mockResolvedValue({ HomePage: () => <p>home</p> });
});

it("認証が完了するまでホームを読み込まない", async () => {
  mockAuth.mockReturnValue({ loading: true, user: null });
  const view = render(<Home />);
  mockAuth.mockReturnValue({ loading: false, user: null });
  view.rerender(<Home />);
  expect(screen.getByText("login")).toBeTruthy();
  expect(mockLoadHome).not.toHaveBeenCalled();
  mockAuth.mockReturnValue({ loading: false, user: { uid: "u" } });
  view.rerender(<Home />);
  expect(await screen.findByText("home")).toBeTruthy();
});

it("取得中にログアウトしたら完了後もログイン画面を保つ", async () => {
  let finish!: () => void;
  mockLoadHome.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = () => resolve({ HomePage: () => <p>home</p> });
    }),
  );
  mockAuth.mockReturnValue({ loading: false, user: { uid: "u" } });
  const view = render(<Home />);
  expect(screen.getByText(HOME_PAGE_TEXT.loading)).toBeTruthy();
  mockAuth.mockReturnValue({ loading: false, user: null });
  view.rerender(<Home />);
  await act(async () => finish());
  expect(screen.getByText("login")).toBeTruthy();
});

it("通常取得の失敗はエラー境界に渡す", async () => {
  mockAuth.mockReturnValue({ loading: false, user: { uid: "u" } });
  mockLoadHome.mockRejectedValueOnce(new Error("chunk unavailable"));
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    render(
      <RootErrorBoundary>
        <Home />
      </RootErrorBoundary>,
    );
    expect(await screen.findByRole("alert")).toBeTruthy();
  } finally {
    log.mockRestore();
  }
});
