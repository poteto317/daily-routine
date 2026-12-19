import { render, screen } from "@testing-library/react";
import Home from "../page";

const mockLoadHome = jest.fn();
const mockAuth = jest.fn();
jest.mock("@/features/auth/context/useAuth", () => ({
  useAuth: () => mockAuth(),
}));
jest.mock("@/features/auth/login/LoginPage", () => ({
  LoginPage: () => <p>login</p>,
}));
jest.mock("@/features/routine/pages/HomePage", () => {
  mockLoadHome();
  return { HomePage: () => <p>home</p> };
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
