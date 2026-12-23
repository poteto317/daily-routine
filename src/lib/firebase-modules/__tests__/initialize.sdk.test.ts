import { initializeFirebaseIfConfigured } from "../initialize";
import { getFirebaseState } from "../state";

// SDK の挙動ごと確かめるため、firebase/app と firebase/auth は実物を使う。
// jest の既定では Node 用の firebase/auth が選ばれ、ポップアップ認証の処理が無いので、
// ブラウザ用のビルドを読み込む。
jest.mock("firebase/auth", () =>
  jest.requireActual(
    "../../../../node_modules/@firebase/auth/dist/browser-cjs/index.js",
  ),
);
jest.mock("firebase/messaging", () => ({
  getMessaging: jest.fn(),
  isSupported: jest.fn(async () => false),
}));
jest.mock("../config", () => ({
  firebaseConfig: {
    apiKey: "k",
    authDomain: "p.firebaseapp.com",
    projectId: "p",
    appId: "a",
  },
  isFirebaseConfigured: true,
}));

const IPHONE_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

describe("initializeFirebaseIfConfigured（実際の Auth SDK）", () => {
  let userAgent: jest.SpyInstance;

  beforeEach(() => {
    userAgent = jest
      .spyOn(window.navigator, "userAgent", "get")
      .mockReturnValue(IPHONE_USER_AGENT);
  });

  afterEach(() => {
    userAgent.mockRestore();
  });

  it("スマホでもポップアップ認証のスクリプトを読み込まずに認証の準備が終わる", async () => {
    initializeFirebaseIfConfigured();

    await getFirebaseState().auth?.authStateReady();

    expect(getFirebaseState().auth).not.toBeNull();
    expect(document.querySelector('script[src*="apis.google.com"]')).toBeNull();
  });

  it("初期化済みの App で再び初期化しても、同じ Auth を使い続ける", () => {
    initializeFirebaseIfConfigured();
    const firstAuth = getFirebaseState().auth;
    expect(firstAuth).not.toBeNull();

    expect(() => initializeFirebaseIfConfigured()).not.toThrow();

    expect(getFirebaseState().auth).toBe(firstAuth);
  });
});
