import { checkDeleteAccount } from "./accountSubmitCases";
import { createAccountAdminDeleteHandler } from "../accountAdminDeleteActions";

jest.mock("../accountAdminPageActionHandlers", () => ({
  submitDeleteAccount: jest.fn(),
}));

describe("accountAdminDeleteActions", () => {
  checkDeleteAccount({ createAccountAdminDeleteHandler });
});
