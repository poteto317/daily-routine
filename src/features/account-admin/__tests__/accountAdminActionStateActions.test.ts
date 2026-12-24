import { checkDeleteAccount, checkCreateAccount } from "./accountSubmitCases";
import { createTestAccount } from "./accountFixture";
import {
  createAccountAdminCreateHandler,
  createAccountAdminDeleteHandler,
  createAccountAdminUpdateHandler,
} from "../accountAdminActionStateActions";

jest.mock("../accountAdminPageActionHandlers", () => ({
  submitCreateAccount: jest.fn(),
  submitDeleteAccount: jest.fn(),
  submitUpdateAccount: jest.fn(),
}));
import { submitUpdateAccount } from "../accountAdminPageActionHandlers";

const account = createTestAccount();

describe("accountAdminActionStateActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  checkCreateAccount({ createAccountAdminCreateHandler });

  it("update handler が preventDefault 後に submitUpdateAccount を呼ぶ", async () => {
    const preventDefault = jest.fn();

    await createAccountAdminUpdateHandler({
      editingAccount: account,
      editDisplayName: "更新後",
      editIsAdmin: false,
      loadAccounts: jest.fn(),
      reportError: jest.fn(),
      clearError: jest.fn(),
      cancelEdit: jest.fn(),
      setActionLoading: jest.fn(),
    })({ preventDefault } as never);

    expect(preventDefault).toHaveBeenCalled();
    expect(submitUpdateAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        editingAccount: account,
        editDisplayName: "更新後",
      }),
    );
  });

  checkDeleteAccount({ createAccountAdminDeleteHandler });
});
