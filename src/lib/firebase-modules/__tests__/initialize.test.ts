import { getApps, initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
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

describe("initializeFirebaseIfConfigured", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsFirebaseConfigured = true;
    (getApps as jest.Mock).mockReturnValue([]);
    setFirebaseState({
      app: null,
      auth: null,
      firestore: null,
    });
  });

  it("設定が不完全なら何も初期化しない", () => {
    mockIsFirebaseConfigured = false;

    initializeFirebaseIfConfigured();

    expect(initializeApp).not.toHaveBeenCalled();
    expect(getFirebaseState().app).toBeNull();
  });

  it("Firestore を遅延し、App・Auth を初期化して状態に保存する", () => {
    initializeFirebaseIfConfigured();

    const state = getFirebaseState();
    expect(state.app).toBe(mockApp);
    expect(getFirestore).not.toHaveBeenCalled();
    expect(initializeAuth).toHaveBeenCalledWith(mockApp, expect.anything());
    expect(state.firestore).toBeNull();
    expect(state.auth).toEqual({ id: "auth" });
  });

  it("getAuth と同じ順の保存先だけを渡し、ポップアップ認証の resolver を渡さない", () => {
    initializeFirebaseIfConfigured();

    expect(jest.mocked(initializeAuth).mock.calls[0][1]).toStrictEqual({
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
      ],
    });
  });

  it("サイトキーがあっても Auth の初期化まで進み例外にならない", async () => {
    const previous = process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY;
    process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY = "test-site-key";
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
});
