import { render } from "@testing-library/react";
import { useAuthSync } from "@/hooks/useAuthSync";
import { isLocalAuthEnabled } from "@/features/auth/storage";
import { getNotificationBootstrapRoutines } from "@/features/routine/storageRoutinesCore";
import { syncRoutinesToFirebase } from "@/features/routine/helpersSync";

const mockLoadAccount = jest.fn();
const mockAdmin = jest.fn().mockResolvedValue(true);
const mockEnsure = jest.fn();
jest.mock("@/features/account-admin/accountService", () => {
  mockLoadAccount();
  return { checkIsAdmin: mockAdmin, ensureAccountRecord: mockEnsure };
});

const mockDateKeyRegistrationLoaded = jest.fn();

jest.mock("@/features/sync/sync/dateKeyMigrationRegistration", () => {
  mockDateKeyRegistrationLoaded();
  return {};
});

jest.mock("@/hooks/useAuthSync", () => ({
  useAuthSync: jest.fn(),
}));

jest.mock("../context/useAuthActions", () => ({
  useAuthActions: () => ({
    signIn: jest.fn(),
    signUp: jest.fn(),
    signOut: jest.fn(),
    signInAnonymous: jest.fn(),
    signInAsTestUser: jest.fn(),
  }),
}));

import { AuthProvider } from "../context/AuthProvider";

describe("AuthProvider wiring", () => {
  it("認証同期の実関数と日付キー移行の登録を渡す", async () => {
    render(
      <AuthProvider>
        <p>child</p>
      </AuthProvider>,
    );

    expect(mockDateKeyRegistrationLoaded).toHaveBeenCalled();
    const deps = (useAuthSync as jest.Mock).mock.calls[0][0].deps;
    expect(deps.isLocalAuthEnabled).toBe(isLocalAuthEnabled);
    expect(mockLoadAccount).not.toHaveBeenCalled();
    await expect(deps.checkIsAdmin("u")).resolves.toBe(true);
    expect(mockAdmin).toHaveBeenCalledWith("u");
    await deps.ensureAccountRecord("u", null, true);
    expect(mockEnsure).toHaveBeenCalledWith("u", null, true);
    expect(deps.getNotificationBootstrapRoutines).toBe(
      getNotificationBootstrapRoutines,
    );
    expect(deps.syncRoutinesToFirebase).toBe(syncRoutinesToFirebase);
  });
});
