import { renderHook } from "@testing-library/react";
import type { User } from "firebase/auth";
import type { AuthSyncDeps } from "@/hooks/authSyncDeps";

const mockHandleAuthStateChanged = jest.fn();

jest.mock("../useAuthStateChangedHandler", () => ({
  useAuthStateChangedHandler: jest.fn(() => mockHandleAuthStateChanged),
}));

jest.mock("../useAuthSyncSubscription", () => ({
  useAuthSyncSubscription: jest.fn(),
}));

import { useAuthStateChangedHandler } from "../useAuthStateChangedHandler";
import { useAuthSyncSubscription } from "../useAuthSyncSubscription";
import { useAuthSync } from "../useAuthSync";

const deps: AuthSyncDeps = {
  isLocalAuthEnabled: true,
  checkIsAdmin: jest.fn(),
  ensureAccountRecord: jest.fn(),
  getNotificationBootstrapRoutines: jest.fn(),
  syncRoutinesToFirebase: jest.fn(),
};

describe("useAuthSync", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("state changed handler と subscription hook を compose する", () => {
    const setUser = jest.fn() as React.Dispatch<
      React.SetStateAction<User | null>
    >;
    const setIsAdmin = jest.fn() as React.Dispatch<
      React.SetStateAction<boolean>
    >;
    const setLoading = jest.fn() as React.Dispatch<
      React.SetStateAction<boolean>
    >;
    const setIsAdminLoading = jest.fn() as React.Dispatch<
      React.SetStateAction<boolean>
    >;

    const setProvisionalUid = jest.fn();

    renderHook(() =>
      useAuthSync({
        setUser,
        setIsAdmin,
        setLoading,
        setIsAdminLoading,
        setProvisionalUid,
        deps,
      }),
    );

    const handlerArgs = (useAuthStateChangedHandler as jest.Mock).mock
      .calls[0][0];
    const subscriptionArgs = (useAuthSyncSubscription as jest.Mock).mock
      .calls[0][0];

    expect(useAuthStateChangedHandler).toHaveBeenCalledWith({
      setUser,
      setIsAdmin,
      setLoading,
      setIsAdminLoading,
      setProvisionalUid,
      deps,
    });
    expect(handlerArgs.deps).toBe(deps);
    expect(handlerArgs.deps.checkIsAdmin).toBe(deps.checkIsAdmin);
    expect(handlerArgs.deps.isLocalAuthEnabled).toBe(true);
    expect(useAuthSyncSubscription).toHaveBeenCalledWith({
      handleAuthStateChanged: mockHandleAuthStateChanged,
      setLoading,
      setIsAdminLoading,
      setProvisionalUid,
      deps,
    });
    expect(subscriptionArgs.deps).toBe(deps);
    expect(subscriptionArgs.deps.ensureAccountRecord).toBe(
      deps.ensureAccountRecord,
    );
    expect(subscriptionArgs.deps.isLocalAuthEnabled).toBe(
      deps.isLocalAuthEnabled,
    );
  });
});
