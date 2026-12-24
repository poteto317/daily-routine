import { checkCreateAccount } from "./accountSubmitCases";
import { createTestAccount } from "./accountFixture";
import {
  createAccountAdminCreateHandler,
  createAccountAdminUpdateHandler,
} from "../accountAdminFormSubmitActions";

jest.mock("../accountAdminPageActionHandlers", () => ({
  submitCreateAccount: jest.fn(),
  submitUpdateAccount: jest.fn(),
}));
import { submitUpdateAccount } from "../accountAdminPageActionHandlers";

const account = createTestAccount();

describe("accountAdminFormSubmitActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  checkCreateAccount({ createAccountAdminCreateHandler });

  it("update handler が preventDefault 後に submitUpdateAccount を呼ぶ", async () => {
    const preventDefault = jest.fn();

    const args = {
      createPassword: "excluded",
      editingAccount: account,
      editDisplayName: "更新後",
      editIsAdmin: false,
      loadAccounts: jest.fn(),
      reportError: jest.fn(),
      clearError: jest.fn(),
      cancelEdit: jest.fn(),
      setActionLoading: jest.fn(),
    };
    const handler = createAccountAdminUpdateHandler(args);
    args.editDisplayName = "changed";
    await handler({ preventDefault } as never);
    expect(submitUpdateAccount).not.toHaveBeenCalledWith(
      expect.objectContaining({ createPassword: expect.anything() }),
    );
    expect(preventDefault).toHaveBeenCalled();
    expect(submitUpdateAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        editingAccount: account,
        editDisplayName: "更新後",
      }),
    );
  });
});
