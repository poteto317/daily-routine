import { getApps, initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getMessaging, isSupported } from "firebase/messaging";
import { getStorage } from "firebase/storage";
import { initializeFirebaseIfConfigured } from "../initialize";
import { getFirebaseState, setFirebaseState } from "../state";

let mockIsFirebaseConfigured = true;
const mockApp = { name: "[DEFAULT]" };

jest.mock("firebase/app", () => ({
  initializeApp: jest.fn(() => mockApp),
  getApps: jest.fn(() => []),
  getApp: jest.fn(() => mockApp),
}));
jest.mock("firebase/auth", () => ({
  initializeAuth: jest.fn(() => ({ id: "auth" })),
  indexedDBLocalPersistence: { id: "indexedDB" },
  browserLocalPersistence: { id: "local" },
  browserSessionPersistence: { id: "session" },
  browserPopupRedirectResolver: { id: "popup" },
}));
jest.mock("firebase/firestore", () => ({
  getFirestore: jest.fn(() => ({ id: "firestore" })),
}));
jest.mock("firebase/storage", () => ({
  getStorage: jest.fn(() => ({ id: "storage" })),
}));
jest.mock("firebase/messaging", () => ({
  getMessaging: jest.fn(() => ({ id: "messaging" })),
  isSupported: jest.fn(),
}));
jest.mock("firebase/app-check", () => ({
  initializeAppCheck: jest.fn(),
  ReCaptchaV3Provider: class {
    readonly siteKey: string;
    constructor(siteKey: string) {
      this.siteKey = siteKey;
    }
  },
}));
jest.mock("../config", () => ({
  firebaseConfig: { apiKey: "k", projectId: "p", appId: "a" },
  get isFirebaseConfigured() {
    return mockIsFirebaseConfigured;
  },
}));

const mockIsSupported = isSupported as jest.MockedFunction<typeof isSupported>;

/** isSupported().then(...) の後続処理を流し切る */
const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("initializeFirebaseIfConfigured", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsFirebaseConfigured = true;
    (getApps as jest.Mock).mockReturnValue([]);
    setFirebaseState({
      app: null,
      auth: null,
      firestore: null,
      storage: null,
      messaging: null,
    });
  });

  it("設定が不完全なら何も初期化しない", () => {
    mockIsFirebaseConfigured = false;

    initializeFirebaseIfConfigured();

    expect(initializeApp).not.toHaveBeenCalled();
    expect(getFirebaseState().app).toBeNull();
  });

  it("Firestore を遅延し、App・Auth・Storage を初期化して状態に保存する", () => {
    mockIsSupported.mockResolvedValue(false);

    initializeFirebaseIfConfigured();

    const state = getFirebaseState();
    expect(state.app).toBe(mockApp);
    expect(getFirestore).not.toHaveBeenCalled();
    expect(initializeAuth).toHaveBeenCalledWith(mockApp, expect.anything());
    expect(getStorage).toHaveBeenCalledWith(mockApp);
    expect(state.firestore).toBeNull();
    expect(state.auth).toEqual({ id: "auth" });
    expect(state.storage).toEqual({ id: "storage" });
  });

  it("getAuth と同じ順の保存先だけを渡し、ポップアップ認証の resolver を渡さない", () => {
    mockIsSupported.mockResolvedValue(false);

    initializeFirebaseIfConfigured();

    expect(jest.mocked(initializeAuth).mock.calls[0][1]).toStrictEqual({
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
      ],
    });
  });

  it("ブラウザが Messaging に対応していれば Messaging も初期化する", async () => {
    mockIsSupported.mockResolvedValue(true);

    initializeFirebaseIfConfigured();
    await flushPromises();

    expect(getMessaging).toHaveBeenCalledWith(mockApp);
    expect(getFirebaseState().messaging).toEqual({ id: "messaging" });
  });

  it("Messaging に対応していなければ Messaging は null のまま", async () => {
    mockIsSupported.mockResolvedValue(false);

    initializeFirebaseIfConfigured();
    await flushPromises();

    expect(getMessaging).not.toHaveBeenCalled();
    expect(getFirebaseState().messaging).toBeNull();
  });

  it("サイトキーがあっても Auth の初期化まで進み例外にならない", async () => {
    const previous = process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY;
    process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY = "test-site-key";
    mockIsSupported.mockResolvedValue(false);
    const { initializeAppCheck } = await import("firebase/app-check");

    try {
      expect(() => initializeFirebaseIfConfigured()).not.toThrow();
      expect(initializeAppCheck).toHaveBeenCalled();
      expect(initializeAuth).toHaveBeenCalledWith(mockApp, expect.anything());
      expect(getFirebaseState().auth).toEqual({ id: "auth" });
    } finally {
      if (previous === undefined) {
        delete process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY;
      } else {
        process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY = previous;
      }
    }
  });

  it("対応判定の間に App が消えていれば Messaging を初期化しない", async () => {
    let resolveSupported: (supported: boolean) => void = () => {};
    mockIsSupported.mockReturnValue(
      new Promise<boolean>((resolve) => {
        resolveSupported = resolve;
      }),
    );

    initializeFirebaseIfConfigured();
    setFirebaseState({ app: null });
    resolveSupported(true);
    await flushPromises();

    expect(getMessaging).not.toHaveBeenCalled();
  });
});
