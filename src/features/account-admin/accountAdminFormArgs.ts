import { pickFields } from "@/lib/pickFields";
import type { Dispatch, SetStateAction } from "react";
import type { Account } from "./types";

type SharedActionDeps = {
  loadAccounts: () => Promise<void>;
  reportError: (message: string) => void;
  clearError: () => void;
  setActionLoading: Dispatch<SetStateAction<boolean>>;
};

export type CreateHandlerArgs = SharedActionDeps & {
  createEmail: string;
  createPassword: string;
  createDisplayName: string;
  createIsAdmin: boolean;
  resetCreateForm: () => void;
};

export type UpdateHandlerArgs = SharedActionDeps & {
  editingAccount: Account | null;
  editDisplayName: string;
  editIsAdmin: boolean;
  cancelEdit: () => void;
};

export const pickCreateArgs = (args: CreateHandlerArgs) =>
  pickFields(
    args,
    "createDisplayName",
    "createEmail",
    "createIsAdmin",
    "createPassword",
    "loadAccounts",
    "reportError",
    "clearError",
    "resetCreateForm",
    "setActionLoading",
  );
export const pickUpdateArgs = (args: UpdateHandlerArgs) =>
  pickFields(
    args,
    "editingAccount",
    "editDisplayName",
    "editIsAdmin",
    "loadAccounts",
    "reportError",
    "clearError",
    "cancelEdit",
    "setActionLoading",
  );
