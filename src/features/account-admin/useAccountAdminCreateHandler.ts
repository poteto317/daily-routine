import { createAccountAdminCreateHandler } from "./accountAdminFormSubmitActions";
import type { CreateHandlerArgs } from "./accountAdminFormArgs";

export const useAccountAdminCreateHandler = (args: CreateHandlerArgs) =>
  createAccountAdminCreateHandler(args);
