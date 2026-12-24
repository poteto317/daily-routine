import { createAccountAdminUpdateHandler } from "./accountAdminFormSubmitActions";
import type { UpdateHandlerArgs } from "./accountAdminFormArgs";

export const useAccountAdminUpdateHandler = (args: UpdateHandlerArgs) =>
  createAccountAdminUpdateHandler(args);
