import type { FormEvent } from "react";
import {
  submitCreateAccount,
  submitUpdateAccount,
} from "./accountAdminPageActionHandlers";
import {
  type CreateHandlerArgs,
  type UpdateHandlerArgs,
  pickCreateArgs,
  pickUpdateArgs,
} from "./accountAdminFormArgs";
export const createAccountAdminCreateHandler = (args: CreateHandlerArgs) => {
  const values = pickCreateArgs(args);
  return async (event: FormEvent) => {
    event.preventDefault();
    await submitCreateAccount({ ...values });
  };
};
export const createAccountAdminUpdateHandler = (args: UpdateHandlerArgs) => {
  const values = pickUpdateArgs(args);
  return async (event: FormEvent) => {
    event.preventDefault();
    await submitUpdateAccount({ ...values });
  };
};
