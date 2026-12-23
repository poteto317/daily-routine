import { renderHook } from "@testing-library/react";
import type { AuthSyncDeps } from "@/hooks/authSyncDeps";
import {
  getCurrentUserId,
  migrateToUserStorage,
  setCurrentUserId,
} from "@/lib/storage/core";

const mockAuthStateChangedHandler = jest.fn();

jest.mock("@/lib/firebase", () => ({ isFirebaseConfigured: false }));

jest.mock("@/lib/storage/core", () => ({
  getCurrentUserId: jest.fn(),
  migrateToUserStorage: jest.fn(),
  setCurrentUserId: jest.fn(),
}));

jest.mock("../authSyncHandlers", () => ({
  createAuthStateChangedHandler: jest.fn(() => mockAuthStateChangedHandler),
}));

import { createAuthStateChangedHandler } from "../authSyncHandlers";
import { useAuthStateChangedHandler } from "../useAuthStateChangedHandler";

const deps: AuthSyncDeps = {
  isLocalAuthEnabled: false,
  checkIsAdmin: jest.fn(),
  ensureAccountRecord: jest.fn(),
  getNotificationBootstrapRoutines: jest.fn(),
  syncRoutinesToFirebase: jest.fn().mockResolvedValue(true),
};

describe("useAuthStateChangedHandler", () => {
  it("認証状態変更 handler を組み立てて unmount 時の mounted 状態も反映する", () => {
    const setUser = jest.fn();
    const setIsAdmin = jest.fn();
    const setLoading = jest.fn();
    const setIsAdminLoading = jest.fn();
    const setProvisionalUid = jest.fn();
    const user = { uid: "user-1" } as never;

    const { result, unmount } = renderHook(() =>
      useAuthStateChangedHandler({
        setUser,
        setIsAdmin,
        setLoading,
        setIsAdminLoading,
        setProvisionalUid,
        deps,
      }),
    );

    result.current(user);

    expect(result.current).not.toBe(mockAuthStateChangedHandler);
    expect(createAuthStateChangedHandler).toHaveBeenCalledWith(
      expect.objectContaining({
        setUser,
        setIsAdmin,
        setLoading,
        setIsAdminLoading,
        setCurrentUserId,
        getCurrentUserId,
        migrateToUserStorage,
        ensureAccountRecord: deps.ensureAccountRecord,
        checkIsAdmin: deps.checkIsAdmin,
        isMounted: expect.any(Function),
      }),
    );
    expect(
      (createAuthStateChangedHandler as jest.Mock).mock.calls[0][0]
        .ensureAccountRecord,
    ).toBe(deps.ensureAccountRecord);
    expect(
      (createAuthStateChangedHandler as jest.Mock).mock.calls[0][0]
        .checkIsAdmin,
    ).toBe(deps.checkIsAdmin);
    expect(mockAuthStateChangedHandler).toHaveBeenCalledWith(user);
    expect(setProvisionalUid).toHaveBeenCalledWith(null);

    const isMounted = (createAuthStateChangedHandler as jest.Mock).mock
      .calls[0][0].isMounted as () => boolean;

    expect(isMounted()).toBe(true);

    unmount();

    expect(isMounted()).toBe(false);
  });

  it("通知再登録では既存値を移行前に読み取り、認証反映後に送る", () => {
    const previous = process.env.NEXT_PUBLIC_FUNCTIONS_URL;
    const endpoint = "https://functions.example.com";
    process.env.NEXT_PUBLIC_FUNCTIONS_URL = endpoint;
    try {
      jest.clearAllMocks();
      jest
        .mocked(deps.getNotificationBootstrapRoutines)
        .mockReturnValueOnce([])
        .mockReturnValueOnce(null);
      const { result } = renderHook(() =>
        useAuthStateChangedHandler({
          setUser: jest.fn(),
          setIsAdmin: jest.fn(),
          setLoading: jest.fn(),
          setIsAdminLoading: jest.fn(),
          setProvisionalUid: jest.fn(),
          deps,
        }),
      );
      result.current({ uid: "owner" } as never);
      result.current({ uid: "other" } as never);
      expect(deps.getNotificationBootstrapRoutines).toHaveBeenNthCalledWith(
        1,
        "owner",
      );
      const [readOrder] = jest.mocked(deps.getNotificationBootstrapRoutines)
        .mock.invocationCallOrder;
      const [authOrder] = mockAuthStateChangedHandler.mock.invocationCallOrder;
      const [sendOrder] = jest.mocked(deps.syncRoutinesToFirebase).mock
        .invocationCallOrder;
      expect(readOrder).toBeLessThan(authOrder);
      expect(authOrder).toBeLessThan(sendOrder);
      expect(deps.syncRoutinesToFirebase).toHaveBeenCalledTimes(1);
      expect(deps.syncRoutinesToFirebase).toHaveBeenCalledWith(
        [],
        endpoint,
        "owner",
      );
    } finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_FUNCTIONS_URL;
      else process.env.NEXT_PUBLIC_FUNCTIONS_URL = previous;
    }
  });

  it("Firebase が未設定（ローカル認証）なら、前回のユーザーの記録に触れない", () => {
    localStorage.setItem("last-signed-in-uid", "before");
    const { result } = renderHook(() =>
      useAuthStateChangedHandler({
        setUser: jest.fn(),
        setIsAdmin: jest.fn(),
        setLoading: jest.fn(),
        setIsAdminLoading: jest.fn(),
        setProvisionalUid: jest.fn(),
        deps,
      }),
    );
    result.current({ uid: "local-user" } as never);
    expect(localStorage.getItem("last-signed-in-uid")).toBe("before");
    result.current(null);
    expect(localStorage.getItem("last-signed-in-uid")).toBe("before");
  });
});
