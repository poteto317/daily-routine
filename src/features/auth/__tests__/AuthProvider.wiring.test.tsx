import { render } from "@testing-library/react";
import { useAuthSync } from "@/hooks/useAuthSync";
import { isLocalAuthEnabled } from "@/features/auth/storage";
import {
  checkIsAdmin,
  ensureAccountRecord,
} from "@/features/account-admin/accountService";
import { getNotificationBootstrapRoutines } from "@/features/routine/storageRoutinesCore";
import { syncRoutinesToFirebase } from "@/features/routine/helpersSync";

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
  it("認証同期の実関数と日付キー移行の登録を渡す", () => {
    render(
      <AuthProvider>
        <p>child</p>
      </AuthProvider>,
    );

    expect(mockDateKeyRegistrationLoaded).toHaveBeenCalled();
    const deps = (useAuthSync as jest.Mock).mock.calls[0][0].deps;
    expect(deps.isLocalAuthEnabled).toBe(isLocalAuthEnabled);
    expect(deps.checkIsAdmin).toBe(checkIsAdmin);
    expect(deps.ensureAccountRecord).toBe(ensureAccountRecord);
    expect(deps.getNotificationBootstrapRoutines).toBe(
      getNotificationBootstrapRoutines,
    );
    expect(deps.syncRoutinesToFirebase).toBe(syncRoutinesToFirebase);
  });
});
