import { checkAccountErrors } from "./accountDataCases";
import { createAccountAdminErrorActions } from "../accountAdminErrorActions";

describe("accountAdminErrorActions", () => {
  checkAccountErrors({ createAccountAdminErrorActions });
});
