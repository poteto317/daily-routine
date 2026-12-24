import { createTestAccount } from "./accountFixture";
import { createAccountAdminAccountListStateResult } from "../accountAdminAccountListStateResult";

const account = createTestAccount();

describe("createAccountAdminAccountListStateResult", () => {
  it("account list state の公開 shape を返す", () => {
    const setAccounts = jest.fn();

    expect(
      createAccountAdminAccountListStateResult({
        accounts: [account],
        setAccounts,
      }),
    ).toEqual({
      accounts: [account],
      setAccounts,
    });
  });
});
