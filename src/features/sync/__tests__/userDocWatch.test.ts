/** @jest-environment node */
import type { DocumentSnapshot, FirestoreError } from "firebase/firestore";

const mockOnSnapshot = jest.fn();
const mockDoc = jest.fn(() => ({ path: "users/user-1" }));
const mockGetSignedInUser = jest.fn();
const mockGetFirestoreInstance = jest.fn(() => ({}));
jest.mock("firebase/firestore", () => ({
  doc: (...args: unknown[]) => mockDoc(...(args as [])),
  onSnapshot: (...args: unknown[]) => mockOnSnapshot(...(args as [])),
}));

jest.mock("@/lib/firebaseFirestore", () => ({
  getFirestoreInstance: (...args: unknown[]) =>
    mockGetFirestoreInstance(...(args as [])),
}));

jest.mock("@/lib/firebase", () => ({
  getSignedInUser: (...args: unknown[]) => mockGetSignedInUser(...(args as [])),
}));

import {
  resetUserDocWatchForTests,
  subscribeUserDoc,
} from "../sync/userDocWatch";

describe("subscribeUserDoc", () => {
  let resolveUser: (user: { uid: string }) => void;
  let rejectUser: (error: Error) => void;

  beforeEach(() => {
    jest.clearAllMocks();
    resetUserDocWatchForTests();
    mockOnSnapshot.mockReturnValue(jest.fn());
    mockGetSignedInUser.mockImplementation(
      () =>
        new Promise<{ uid: string }>((resolve, reject) => {
          resolveUser = resolve;
          rejectUser = reject;
        }),
    );
  });

  afterEach(() => {
    resetUserDocWatchForTests();
  });

  it("2 回 subscribe しても onSnapshot は 1 回で、snapshot は両方に届く", async () => {
    const a = { onData: jest.fn(), onError: jest.fn() };
    const b = { onData: jest.fn(), onError: jest.fn() };
    const unsubA = subscribeUserDoc(a);
    const unsubB = subscribeUserDoc(b);

    resolveUser({ uid: "user-1" });
    await Promise.resolve();
    await Promise.resolve();

    expect(mockDoc).toHaveBeenCalledWith({}, "users", "user-1");
    expect(mockOnSnapshot).toHaveBeenCalledTimes(1);
    const successHandler = mockOnSnapshot.mock.calls[0][1] as (
      snap: DocumentSnapshot,
    ) => void;
    const snap = { exists: () => true } as DocumentSnapshot;
    successHandler(snap);

    expect(a.onData).toHaveBeenCalledWith(snap);
    expect(b.onData).toHaveBeenCalledWith(snap);

    unsubA();
    expect(mockOnSnapshot.mock.results[0].value).not.toHaveBeenCalled();

    successHandler(snap);
    expect(a.onData).toHaveBeenCalledTimes(1);
    expect(b.onData).toHaveBeenCalledTimes(2);

    unsubB();
    expect(mockOnSnapshot.mock.results[0].value).toHaveBeenCalledTimes(1);
  });

  it("getSignedInUser 解決前は onSnapshot せず、全キャンセルなら張らない", async () => {
    const unsub = subscribeUserDoc({ onData: jest.fn(), onError: jest.fn() });
    expect(mockOnSnapshot).not.toHaveBeenCalled();
    unsub();
    resolveUser({ uid: "user-1" });
    await Promise.resolve();
    await Promise.resolve();
    expect(mockOnSnapshot).not.toHaveBeenCalled();
  });

  it("in-flight 中に片方だけ解除しても残購読で 1 本張る", async () => {
    const unsubA = subscribeUserDoc({ onData: jest.fn(), onError: jest.fn() });
    subscribeUserDoc({ onData: jest.fn(), onError: jest.fn() });
    unsubA();
    resolveUser({ uid: "user-1" });
    await Promise.resolve();
    await Promise.resolve();
    expect(mockOnSnapshot).toHaveBeenCalledTimes(1);
  });

  it("getSignedInUser 失敗では onSnapshot しない", async () => {
    subscribeUserDoc({ onData: jest.fn(), onError: jest.fn() });
    rejectUser(new Error("auth failed"));
    await Promise.resolve();
    await Promise.resolve();
    expect(mockOnSnapshot).not.toHaveBeenCalled();
  });

  it("共有試行が失敗したあと残購読があればもう 1 回 ensure する", async () => {
    mockGetSignedInUser.mockReset();
    mockGetSignedInUser
      .mockRejectedValueOnce(new Error("auth failed"))
      .mockResolvedValueOnce({ uid: "user-1" });

    subscribeUserDoc({ onData: jest.fn(), onError: jest.fn() });
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));
    expect(mockGetSignedInUser).toHaveBeenCalledTimes(2);
    expect(mockOnSnapshot).toHaveBeenCalledTimes(1);
  });

  it("2 回とも失敗したら onSnapshot せず、それ以上は試さない", async () => {
    mockGetSignedInUser.mockReset();
    mockGetSignedInUser.mockRejectedValue(new Error("not signed in"));

    subscribeUserDoc({ onData: jest.fn(), onError: jest.fn() });
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));
    expect(mockGetSignedInUser).toHaveBeenCalledTimes(2);
    expect(mockOnSnapshot).not.toHaveBeenCalled();
  });

  it("onSnapshot エラーは残っている listener に届く", async () => {
    const onError = jest.fn();
    subscribeUserDoc({ onData: jest.fn(), onError });
    resolveUser({ uid: "user-1" });
    await Promise.resolve();
    await Promise.resolve();
    const errorHandler = mockOnSnapshot.mock.calls[0][2] as (
      error: FirestoreError,
    ) => void;
    const err = new Error("network") as FirestoreError;
    errorHandler(err);
    expect(onError).toHaveBeenCalledWith(err);
  });
});
