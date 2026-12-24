import { pickFields } from "@/lib/pickFields";
import type { Dispatch, SetStateAction } from "react";

type CreateAccountAdminEditFieldsStateResultArgs = {
  editDisplayName: string;
  editIsAdmin: boolean;
  setEditDisplayName: Dispatch<SetStateAction<string>>;
  setEditIsAdmin: Dispatch<SetStateAction<boolean>>;
};

export const createAccountAdminEditFieldsStateResult = (
  args: CreateAccountAdminEditFieldsStateResultArgs,
) =>
  pickFields(
    args,
    "editDisplayName",
    "editIsAdmin",
    "setEditDisplayName",
    "setEditIsAdmin",
  );
