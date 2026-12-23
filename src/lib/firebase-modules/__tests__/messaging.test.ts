import type { Messaging } from "firebase/messaging";
import { getFcmServiceWorkerRegistration } from "@/hooks/serviceWorkerRegistration";
import { deleteFCMToken, getFCMToken } from "../messaging";
import { loadMessaging, type LoadedMessaging } from "../messagingLoader";

jest.mock("@/hooks/serviceWorkerRegistration", () => ({
  getFcmServiceWorkerRegistration: jest.fn(),
}));

jest.mock("../messagingLoader", () => ({ loadMessaging: jest.fn() }));

const mockLoadMessaging = jest.mocked(loadMessaging);
const mockGetToken = jest.fn<Promise<string>, unknown[]>();
const mockDeleteToken = jest.fn<Promise<boolean>, unknown[]>();
const messaging = {} as Messaging;
const loaded: LoadedMessaging = {
  messaging,
  getToken: mockGetToken,
  deleteToken: mockDeleteToken,
};
const mockGetRegistration =
  getFcmServiceWorkerRegistration as jest.MockedFunction<
    typeof getFcmServiceWorkerRegistration
  >;

describe("getFCMToken", () => {
  const originalNotification = global.Notification;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(global, "Notification", {
      configurable: true,
      value: { permission: "granted", requestPermission: jest.fn() },
    });
    mockLoadMessaging.mockResolvedValue(loaded);
  });

  afterEach(() => {
    Object.defineProperty(global, "Notification", {
      configurable: true,
      value: originalNotification,
    });
  });

  it.each([
    ["対応していない", async () => null],
    [
      "コードの取得か初期化に失敗した",
      async () => {
        throw new Error("Loading chunk failed");
      },
    ],
  ])("%sならmessaging-not-availableを投げる", async (_name, load) => {
    mockLoadMessaging.mockImplementation(load);

    await expect(getFCMToken()).rejects.toMatchObject({
      name: "FirebaseError",
      code: "messaging-not-available",
    });
    expect(mockGetToken).not.toHaveBeenCalled();
  });

  it.each(["default", "denied"] as const)(
    "通知権限が%sなら許可を要求せずpermission-deniedを投げる",
    async (permission) => {
      const requestPermission = jest.fn();
      Object.defineProperty(global, "Notification", {
        configurable: true,
        value: { permission, requestPermission },
      });

      await expect(getFCMToken()).rejects.toMatchObject({
        name: "FirebaseError",
        code: "permission-denied",
      });

      expect(requestPermission).not.toHaveBeenCalled();
      expect(mockGetRegistration).not.toHaveBeenCalled();
      expect(mockGetToken).not.toHaveBeenCalled();
    },
  );

  it("FCM用Service Workerでトークンを取得する", async () => {
    const registration = {} as ServiceWorkerRegistration;
    mockGetRegistration.mockResolvedValue(registration);
    mockGetToken.mockResolvedValue("token-123");

    await expect(getFCMToken()).resolves.toBe("token-123");

    expect(mockGetRegistration).toHaveBeenCalledTimes(1);
    expect(mockGetToken).toHaveBeenCalledWith(messaging, {
      vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
  });

  it("Messaging の初期化が完了してからトークンを取得する", async () => {
    const pending = Promise.withResolvers<LoadedMessaging>();
    mockLoadMessaging.mockReturnValueOnce(pending.promise);
    mockGetRegistration.mockResolvedValue(undefined);
    mockGetToken.mockResolvedValue("after-initialization");

    const acquisition = getFCMToken();
    await Promise.resolve();
    expect(mockGetToken).not.toHaveBeenCalled();
    pending.resolve(loaded);
    await expect(acquisition).resolves.toBe("after-initialization");
  });

  it("初期化を待っている間に通知許可を失ったら SDK を呼ばない", async () => {
    const pending = Promise.withResolvers<LoadedMessaging>();
    mockLoadMessaging.mockReturnValueOnce(pending.promise);
    const acquisition = getFCMToken();
    Object.defineProperty(global, "Notification", {
      configurable: true,
      value: { permission: "denied", requestPermission: jest.fn() },
    });
    pending.resolve(loaded);
    await expect(acquisition).rejects.toMatchObject({
      code: "permission-denied",
    });
    expect(mockGetToken).not.toHaveBeenCalled();
  });

  it("Firebase SDKが空トークンを返したらtoken-not-generatedを投げる", async () => {
    mockGetRegistration.mockResolvedValue(undefined);
    mockGetToken.mockResolvedValue("");

    await expect(getFCMToken()).rejects.toMatchObject({
      name: "FirebaseError",
      code: "token-not-generated",
    });
  });

  it("Firebase SDK例外をtoken-retrieval-failedへ変換する", async () => {
    mockGetRegistration.mockResolvedValue(undefined);
    mockGetToken.mockRejectedValue(new Error("network down"));

    await expect(getFCMToken()).rejects.toMatchObject({
      name: "FirebaseError",
      code: "token-retrieval-failed",
    });
  });
});

describe("deleteFCMToken", () => {
  beforeEach(() => jest.clearAllMocks());

  it("Messaging の初期化を待ってからトークンを消す", async () => {
    const pending = Promise.withResolvers<LoadedMessaging>();
    mockLoadMessaging.mockReturnValueOnce(pending.promise);
    mockDeleteToken.mockResolvedValue(true);

    const deletion = deleteFCMToken();
    await Promise.resolve();
    expect(mockDeleteToken).not.toHaveBeenCalled();
    pending.resolve(loaded);
    await expect(deletion).resolves.toBe(true);
    expect(mockDeleteToken).toHaveBeenCalledWith(messaging);
  });

  it("対応していないときも、読み込みに失敗したときも false を返す", async () => {
    mockLoadMessaging.mockResolvedValueOnce(null);
    await expect(deleteFCMToken()).resolves.toBe(false);
    mockLoadMessaging.mockRejectedValueOnce(new Error("offline"));
    await expect(deleteFCMToken()).resolves.toBe(false);
    expect(mockDeleteToken).not.toHaveBeenCalled();
  });
});
