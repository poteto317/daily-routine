import { warmHome, loadHome } from "../loadHome";

let mockConfigured = true;
const mockAuth = {
  authStateReady: jest.fn(),
  currentUser: null as { uid: string } | null,
};
const mockLocalEnabled = jest.fn();
const mockLocalUser = jest.fn();
const mockLoad = jest.fn();

jest.mock("@/lib/firebase", () => ({
  get isFirebaseConfigured() {
    return mockConfigured;
  },
  getAuthInstance: () => mockAuth,
}));
jest.mock("@/services/localAuthService", () => ({
  shouldUseLocalAuth: () => mockLocalEnabled(),
  getLocalAuthUser: () => mockLocalUser(),
}));
jest.mock("@/features/routine/pages/HomePage", () => {
  mockLoad();
  return { HomePage: () => null };
});

beforeEach(() => {
  jest.resetModules();
  jest.resetAllMocks();
  mockConfigured = true;
  mockAuth.currentUser = null;
  localStorage.clear();
});

it("Firebase の復元が終わりユーザーを確認できた場合のみ取得する", async () => {
  let finish!: () => void;
  mockAuth.authStateReady.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  const task = warmHome();
  expect(mockLoad).not.toHaveBeenCalled();
  mockAuth.currentUser = { uid: "u" };
  finish();
  await task;
  expect(mockLoad).toHaveBeenCalledTimes(1);
});

it("Firebase 未ログインならローカルのユーザーに切り替えない", async () => {
  mockLocalEnabled.mockReturnValue(true);
  mockLocalUser.mockReturnValue({ uid: "u" });
  await warmHome();
  expect(mockLocalUser).not.toHaveBeenCalled();
  expect(mockLoad).not.toHaveBeenCalled();
});

it("ローカル認証が有効でユーザーがいる場合だけ取得する", async () => {
  mockConfigured = false;
  mockLocalEnabled.mockReturnValue(false);
  await warmHome();
  expect(mockLocalUser).not.toHaveBeenCalled();
  mockLocalEnabled.mockReturnValue(true);
  await warmHome();
  expect(mockLoad).not.toHaveBeenCalled();
  mockLocalUser.mockReturnValue({ uid: "u" });
  await warmHome();
  expect(mockLoad).toHaveBeenCalledTimes(1);
});

it("復元の失敗は通常の読み込みを妨げない", async () => {
  mockAuth.authStateReady.mockRejectedValueOnce(Error("unavailable"));
  await warmHome();
  expect(mockLoad).not.toHaveBeenCalled();
  await loadHome();
  expect(mockLoad).toHaveBeenCalledTimes(1);
});

it("先読みでモジュール取得に失敗しても通常取得で再試行できる", async () => {
  mockAuth.currentUser = { uid: "u" };
  mockLoad.mockImplementationOnce(() => {
    throw new Error("chunk unavailable");
  });
  await warmHome();
  await loadHome();
  expect(mockLoad).toHaveBeenCalledTimes(2);
});

it("前回のログインの記録があれば、照会が終わらなくても取得する", async () => {
  localStorage.setItem("last-signed-in-uid", "u");
  mockAuth.authStateReady.mockReturnValue(new Promise(() => {}));
  await warmHome();
  expect(mockLoad).toHaveBeenCalledTimes(1);
});
