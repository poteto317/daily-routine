import type { AccountAdminPageActionBindings } from "./accountAdminPageActionBindings";
import { createAccountAdminActionsResult } from "./accountAdminActionsResult";
import { useAccountAdminActionHandlers } from "./useAccountAdminActionHandlers";
import { useAccountAdminActionState } from "./useAccountAdminActionState";

export const useAccountAdminActions = (
  params: AccountAdminPageActionBindings,
) => {
  const { actionLoading, setActionLoading } = useAccountAdminActionState();
  const handlers = useAccountAdminActionHandlers({
    ...params,
    setActionLoading,
  });
  return createAccountAdminActionsResult({
    actionLoading,
    ...handlers,
  });
};
