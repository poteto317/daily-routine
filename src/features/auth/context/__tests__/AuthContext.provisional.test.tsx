import { StrictMode, useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  mockGetAuthInstance,
  mockOnAuthStateChanged,
  setupAuthTestDefaults,
  withMockAuthInstance,
} from "./AuthContext.test-setup";
import { AuthProvider } from "@/features/auth";
import { AuthenticatedPage } from "@/features/auth/AuthenticatedPage";
import { getStorageItem, setCurrentUserId } from "@/lib/storage/core";

jest.mock("@/features/auth/login/LoginPage", () => ({
  LoginPage: () => <p>ログイン画面</p>,
}));

const RECORD = "last-signed-in-uid";
const ROUTINES = "routines";
let notify: (user: unknown) => void;
let mounts = 0;

/** 最初の描画で、手元のデータを読む画面 */
const Home = () => {
  const [routines] = useState(() => {
    mounts++;
    return getStorageItem<string[]>(ROUTINES, []);
  });
  return (
    <>
      <p>データ: {routines.join()}</p>
      <input aria-label="入力" />
    </>
  );
};

const renderApp = (strict = false) => {
  const app = (
    <AuthProvider>
      <AuthenticatedPage>
        <Home />
      </AuthenticatedPage>
    </AuthProvider>
  );
  return render(strict ? <StrictMode>{app}</StrictMode> : app);
};

const user = (uid: string) => ({ uid, email: null, isAnonymous: false });
const settle = (value: unknown) => act(async () => notify(value));

describe("照会が終わる前の表示", () => {
  beforeEach(() => {
    setupAuthTestDefaults();
    withMockAuthInstance();
    mockOnAuthStateChanged.mockImplementation((_, callback) => {
      notify = callback as typeof notify;
      return jest.fn();
    });
    localStorage.clear();
    localStorage.setItem(`user:a:${ROUTINES}`, JSON.stringify(["aの予定"]));
    localStorage.setItem(`user:b:${ROUTINES}`, JSON.stringify(["bの予定"]));
    setCurrentUserId(null);
    mounts = 0;
  });

  it("前回のユーザーのデータを出し、同じユーザーなら画面の状態を保つ", async () => {
    localStorage.setItem(RECORD, "a");
    renderApp();
    expect(screen.getByText("データ: aの予定")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("入力"), {
      target: { value: "入力中" },
    });
    await settle(user("a"));
    expect(screen.getByLabelText("入力")).toHaveValue("入力中");
    expect(mounts).toBe(1);
    expect(localStorage.getItem(RECORD)).toBe("a");
  });

  it("別のユーザーなら作り直し、記録も更新する", async () => {
    localStorage.setItem(RECORD, "a");
    renderApp();
    await settle(user("b"));
    expect(screen.getByText("データ: bの予定")).toBeInTheDocument();
    expect(screen.queryByText(/aの予定/)).not.toBeInTheDocument();
    expect(localStorage.getItem(RECORD)).toBe("b");
  });

  it("未ログインならログイン画面にし、記録を消す", async () => {
    localStorage.setItem(RECORD, "a");
    renderApp();
    await settle(null);
    expect(screen.getByText("ログイン画面")).toBeInTheDocument();
    expect(screen.queryByText(/データ/)).not.toBeInTheDocument();
    expect(localStorage.getItem(RECORD)).toBeNull();
  });

  it("記録が無ければ照会を待ち、ログイン中なら記録する", async () => {
    renderApp();
    expect(screen.queryByText(/データ/)).not.toBeInTheDocument();
    await settle(user("a"));
    expect(screen.getByText("データ: aの予定")).toBeInTheDocument();
    expect(localStorage.getItem(RECORD)).toBe("a");
  });

  it("StrictMode で準備が 2 回動いても表示できる", () => {
    localStorage.setItem(RECORD, "a");
    renderApp(true);
    expect(screen.getByText("データ: aの予定")).toBeInTheDocument();
  });

  it("Auth を取得できなければ先に表示しない", async () => {
    localStorage.setItem(RECORD, "a");
    mockGetAuthInstance.mockImplementation(() => {
      throw new Error("unavailable");
    });
    renderApp();
    expect(await screen.findByText("ログイン画面")).toBeInTheDocument();
    expect(screen.queryByText(/データ/)).not.toBeInTheDocument();
  });
});
