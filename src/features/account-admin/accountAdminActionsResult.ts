import { pickFields } from "@/lib/pickFields";
type AccountAdminActionsResultArgs = {
  actionLoading: boolean;
  handleCreate: (event: React.FormEvent) => Promise<void>;
  handleUpdate: (event: React.FormEvent) => Promise<void>;
  handleDelete: (account: import("./types").Account) => Promise<void>;
};

export const createAccountAdminActionsResult = (
  args: AccountAdminActionsResultArgs,
) =>
  pickFields(
    args,
    "actionLoading",
    "handleCreate",
    "handleUpdate",
    "handleDelete",
  );
