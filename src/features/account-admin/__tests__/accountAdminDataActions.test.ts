import {
  checkAccountErrors,
  checkInitAccounts,
  checkLoadAccounts,
} from "./accountDataCases";

import {
  createAccountAdminErrorActions,
  createInitAccountAdminDataAction,
  createLoadAccountsAction,
} from "../accountAdminDataActions";

describe("accountAdminDataActions", () => {
  checkLoadAccounts({ createLoadAccountsAction });

  checkInitAccounts({ createInitAccountAdminDataAction });

  checkAccountErrors({ createAccountAdminErrorActions });
});
