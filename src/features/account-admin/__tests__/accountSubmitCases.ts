import { createTestAccount } from "./accountFixture";
import {
  submitCreateAccount,
  submitDeleteAccount,
} from "../accountAdminPageActionHandlers";

export const checkCreateAccount = ({
  createAccountAdminCreateHandler,
}: Pick<
  typeof import("../accountAdminActionStateActions"),
  "createAccountAdminCreateHandler"
>) => {
  it("create handler が preventDefault 後に submitCreateAccount を呼ぶ", async () => {
    const preventDefault = jest.fn();

    await createAccountAdminCreateHandler({
      createEmail: "user@example.com",
      createPassword: "secret123",
      createDisplayName: "ユーザー",
      createIsAdmin: true,
      loadAccounts: jest.fn(),
      reportError: jest.fn(),
      clearError: jest.fn(),
      resetCreateForm: jest.fn(),
      setActionLoading: jest.fn(),
    })({ preventDefault } as never);

    expect(preventDefault).toHaveBeenCalled();
    expect(submitCreateAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        createEmail: "user@example.com",
      }),
    );
  });
};

export const checkDeleteAccount = ({
  createAccountAdminDeleteHandler,
}: Pick<
  typeof import("../accountAdminActionStateActions"),
  "createAccountAdminDeleteHandler"
>) => {
  const account = createTestAccount();
  it("delete handler が submitDeleteAccount を呼ぶ", async () => {
    await createAccountAdminDeleteHandler({
      account,
      currentUid: "u2",
      loadAccounts: jest.fn(),
      reportError: jest.fn(),
      clearError: jest.fn(),
      setActionLoading: jest.fn(),
    })();

    expect(submitDeleteAccount).toHaveBeenCalledWith(
      expect.objectContaining({ account, currentUid: "u2" }),
    );
  });
};
