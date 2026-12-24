import { pickFields } from "@/lib/pickFields";
import type { Dispatch, SetStateAction } from "react";

type CreateAccountAdminCreateFormVisibilityStateResultArgs = {
  closeCreateForm: () => void;
  setShowCreateForm: Dispatch<SetStateAction<boolean>>;
  showCreateForm: boolean;
  toggleCreateForm: () => void;
};

export const createAccountAdminCreateFormVisibilityStateResult = (
  args: CreateAccountAdminCreateFormVisibilityStateResultArgs,
) =>
  pickFields(
    args,
    "closeCreateForm",
    "setShowCreateForm",
    "showCreateForm",
    "toggleCreateForm",
  );
