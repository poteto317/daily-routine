import { checkInitAccounts } from "./accountDataCases";
import { createInitAccountAdminDataAction } from "../accountAdminInitializationActions";

describe("accountAdminInitializationActions", () => {
  checkInitAccounts({ createInitAccountAdminDataAction });
});
