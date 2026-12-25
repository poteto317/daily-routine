import {
  resetWatchRemoteForTests,
  watchRemoteChanges,
} from "../sync/watchRemote";
import {
  expectUploadEcho,
  isUploadEchoMissing,
  resetUploadEchoForTests,
} from "../sync/pendingUploadEcho";
import { resetUserDocWatchForTests } from "../sync/userDocWatch";

// ---------- firebase モック ----------
const mockOnSnapshot = jest.fn();
const mockDoc = jest.fn(() => ({ path: "users/user-1" }));
const mockGetSignedInUser = jest.fn();
jest.mock("firebase/firestore", () => ({
  doc: (...args: unknown[]) => mockDoc(...(args as [])),
  onSnapshot: (...args: unknown[]) => mockOnSnapshot(...(args as [])),
}));

jest.mock("@/lib/firebaseFirestore", () => ({
  getFirestoreInstance: jest.fn(() => ({})),
}));

jest.mock("@/lib/firebase", () => ({
  getSignedInUser: (...args: unknown[]) => mockGetSignedInUser(...(args as [])),
}));
// ------------------------------------

jest.mock("../sync/deviceId", () => ({
  getDeviceId: jest.fn(() => "device-a"),
}));

jest.mock("../sync/remoteChangeNotification", () => ({
  notifyRemoteChange: jest.fn(),
}));

jest.mock("../sync/remoteStatus", () => ({
  setSyncStatusFromComparison: jest.fn(),
}));

jest.mock("../sync/statusStore", () => ({
  setSyncStatus: jest.fn(),
}));

// extractTimestamp は本番実装を使う（ISO / 解釈不能の経路を残す）

jest.mock("../sync/errorMessage", () => ({
  getSyncErrorMessage: jest.fn((_err: unknown, msg: string) => msg),
}));

import * as remoteChangeNotification from "../sync/remoteChangeNotification";
import * as remoteStatus from "../sync/remoteStatus";
import * as statusStore from "../sync/statusStore";

const mockNotifyRemoteChange =
  remoteChangeNotification.notifyRemoteChange as jest.MockedFunction<
    typeof remoteChangeNotification.notifyRemoteChange
  >;
const mockSetSyncStatusFromComparison =
  remoteStatus.setSyncStatusFromComparison as jest.MockedFunction<
    typeof remoteStatus.setSyncStatusFromComparison
  >;
const mockSetSyncStatus = statusStore.setSyncStatus as jest.MockedFunction<
  typeof statusStore.setSyncStatus
>;

const makeSnapshot = (exists: boolean, data?: Record<string, unknown>) => ({
  exists: () => exists,
  data: () => data ?? {},
});

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe("watchRemoteChanges", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetWatchRemoteForTests();
    resetUserDocWatchForTests();
    mockGetSignedInUser.mockResolvedValue({ uid: "user-1" });
    mockOnSnapshot.mockReturnValue(() => undefined);
  });

  afterEach(() => {
    resetWatchRemoteForTests();
    resetUserDocWatchForTests();
  });

  it("常に Unsubscribe 関数を返す", async () => {
    const result = watchRemoteChanges(jest.fn());
    expect(typeof result).toBe("function");
    await flush();
  });

  it("2 回呼んでも onSnapshot は 1 回、全解除後の再購読で 2 回目", async () => {
    const fsUnsub = jest.fn();
    mockOnSnapshot.mockReturnValue(fsUnsub);
    const unsubA = watchRemoteChanges(jest.fn());
    const unsubB = watchRemoteChanges(jest.fn());
    await flush();
    expect(mockOnSnapshot).toHaveBeenCalledTimes(1);
    unsubA();
    expect(fsUnsub).not.toHaveBeenCalled();
    unsubB();
    expect(fsUnsub).toHaveBeenCalledTimes(1);

    watchRemoteChanges(jest.fn());
    await flush();
    expect(mockOnSnapshot).toHaveBeenCalledTimes(2);
  });

  it("この端末のアップロードが購読に届いたら、控えを消す", async () => {
    resetUploadEchoForTests();
    expectUploadEcho("user-1", 200);
    watchRemoteChanges(jest.fn());
    await flush();
    const receive = mockOnSnapshot.mock.calls[0][1] as (
      snapshot: ReturnType<typeof makeSnapshot>,
    ) => void;

    receive(makeSnapshot(true, { deviceId: "device-a", lastModified: 100 }));
    expect(isUploadEchoMissing("user-1", 100)).toBe(true);
    receive(makeSnapshot(true, { deviceId: "device-a", lastModified: 200 }));
    expect(isUploadEchoMissing("user-1", 100)).toBe(false);
  });

  it("スナップショットが存在しない場合 callback(false) を呼び setSyncStatusFromComparison(0) を呼ぶ", async () => {
    const callback = jest.fn();
    watchRemoteChanges(callback);
    await flush();

    const successHandler = mockOnSnapshot.mock.calls[0][1] as (
      snapshot: ReturnType<typeof makeSnapshot>,
    ) => void;
    successHandler(makeSnapshot(false));

    expect(callback).toHaveBeenCalledWith(false);
    expect(mockSetSyncStatusFromComparison).toHaveBeenCalledWith(0);
    expect(mockNotifyRemoteChange).not.toHaveBeenCalled();
  });

  it("同じデバイスからの変更は callback(false) を呼び notifyRemoteChange を呼ばない", async () => {
    const callback = jest.fn();
    watchRemoteChanges(callback);
    await flush();

    const successHandler = mockOnSnapshot.mock.calls[0][1] as (
      snapshot: ReturnType<typeof makeSnapshot>,
    ) => void;
    successHandler(
      makeSnapshot(true, {
        deviceId: "device-a",
        lastModified: 9999,
      }),
    );

    expect(callback).toHaveBeenCalledWith(false);
    expect(mockNotifyRemoteChange).not.toHaveBeenCalled();
    expect(mockSetSyncStatusFromComparison).toHaveBeenCalledWith(9999);
  });

  it("別デバイスからの変更は callback(true) を呼ぶ", async () => {
    const callback = jest.fn();
    watchRemoteChanges(callback);
    await flush();

    const successHandler = mockOnSnapshot.mock.calls[0][1] as (
      snapshot: ReturnType<typeof makeSnapshot>,
    ) => void;
    successHandler(
      makeSnapshot(true, {
        deviceId: "device-b",
        lastModified: 9999,
      }),
    );

    expect(callback).toHaveBeenCalledWith(true);
    expect(mockSetSyncStatusFromComparison).toHaveBeenCalledWith(9999);
  });

  it("別デバイスからの変更は notifyRemoteChange を購読数に関わらず 1 回呼ぶ", async () => {
    const callbackA = jest.fn();
    const callbackB = jest.fn();
    watchRemoteChanges(callbackA);
    watchRemoteChanges(callbackB);
    await flush();

    const successHandler = mockOnSnapshot.mock.calls[0][1] as (
      snapshot: ReturnType<typeof makeSnapshot>,
    ) => void;
    successHandler(
      makeSnapshot(true, {
        deviceId: "device-b",
        lastModified: 9999,
      }),
    );

    expect(callbackA).toHaveBeenCalledWith(true);
    expect(callbackB).toHaveBeenCalledWith(true);
    expect(mockNotifyRemoteChange).toHaveBeenCalledTimes(1);
  });

  it("lastModified が 0 の場合は hasChanges=false で callback(false) を呼ぶ", async () => {
    const callback = jest.fn();
    watchRemoteChanges(callback);
    await flush();

    const successHandler = mockOnSnapshot.mock.calls[0][1] as (
      snapshot: ReturnType<typeof makeSnapshot>,
    ) => void;
    successHandler(
      makeSnapshot(true, {
        deviceId: "device-b",
        lastModified: 0,
      }),
    );

    expect(callback).toHaveBeenCalledWith(false);
    expect(mockNotifyRemoteChange).not.toHaveBeenCalled();
  });

  it("ISO 文字列の lastModified をミリ秒に変換して比較する", async () => {
    const iso = "2026-10-30T00:00:00.000Z";
    watchRemoteChanges(jest.fn());
    await flush();

    const successHandler = mockOnSnapshot.mock.calls[0][1] as (
      snapshot: ReturnType<typeof makeSnapshot>,
    ) => void;
    successHandler(
      makeSnapshot(true, {
        deviceId: "device-a",
        lastModified: iso,
      }),
    );

    expect(mockSetSyncStatusFromComparison).toHaveBeenCalledWith(
      Date.parse(iso),
    );
  });

  it.each([
    ["解釈できない文字列", "not-a-date"],
    ["オブジェクト", { seconds: 1 }],
    ["NaN", Number.NaN],
    ["null", null],
  ])("lastModified が%sのときは 0 として扱う", async (_label, value) => {
    watchRemoteChanges(jest.fn());
    await flush();

    const successHandler = mockOnSnapshot.mock.calls[0][1] as (
      snapshot: ReturnType<typeof makeSnapshot>,
    ) => void;
    successHandler(
      makeSnapshot(true, {
        deviceId: "device-a",
        lastModified: value,
      }),
    );

    expect(mockSetSyncStatusFromComparison).toHaveBeenCalledWith(0);
  });

  it("onSnapshot エラー時は setSyncStatus にエラーメッセージを設定する", async () => {
    watchRemoteChanges(jest.fn());
    await flush();

    const errorHandler = mockOnSnapshot.mock.calls[0][2] as (
      error: Error,
    ) => void;
    errorHandler(new Error("network error"));

    expect(mockSetSyncStatus).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.any(String) }),
    );
  });

  it("getSignedInUser が失敗しても解除関数を返し onSnapshot せず status も変えない", async () => {
    mockGetSignedInUser.mockRejectedValue(new Error("auth error"));

    const result = watchRemoteChanges(jest.fn());
    await flush();

    expect(typeof result).toBe("function");
    expect(mockOnSnapshot).not.toHaveBeenCalled();
    expect(mockSetSyncStatus).not.toHaveBeenCalled();
    expect(mockSetSyncStatusFromComparison).not.toHaveBeenCalled();
  });
});
