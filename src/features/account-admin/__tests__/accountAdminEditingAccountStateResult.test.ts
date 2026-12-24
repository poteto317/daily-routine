import { createTestAccount } from "./accountFixture";
import { createAccountAdminEditingAccountStateResult } from "../accountAdminEditingAccountStateResult";

const account = createTestAccount();

describe("createAccountAdminEditingAccountStateResult", () => {
  it("editing account state の公開 shape を返す", () => {
    const setEditingAccount = jest.fn();

    expect(
      createAccountAdminEditingAccountStateResult({
        editingAccount: account,
        setEditingAccount,
      }),
    ).toEqual({
      editingAccount: account,
      setEditingAccount,
    });
  });
});
