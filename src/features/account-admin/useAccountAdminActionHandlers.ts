import type { Dispatch, SetStateAction } from "react";
import { createAccountAdminActionHandlersResult } from "./accountAdminActionHandlersResult";
import type { AccountAdminPageActionBindings } from "./accountAdminPageActionBindings";
import { useAccountAdminCreateHandler } from "./useAccountAdminCreateHandler";
import { useAccountAdminDeleteHandler } from "./useAccountAdminDeleteHandler";
import { useAccountAdminUpdateHandler } from "./useAccountAdminUpdateHandler";

type ActionDeps = AccountAdminPageActionBindings & {
  setActionLoading: Dispatch<SetStateAction<boolean>>;
};

export const useAccountAdminActionHandlers = ({
  cancelEdit,
  clearError,
  createDisplayName,
  createEmail,
  createIsAdmin,
  createPassword,
  currentUid,
  editDisplayName,
  editIsAdmin,
  editingAccount,
  loadAccounts,
  reportError,
  resetCreateForm,
  setActionLoading,
}: ActionDeps) => {
  const handleCreate = useAccountAdminCreateHandler({
    createDisplayName,
    createEmail,
    createIsAdmin,
    createPassword,
    loadAccounts,
    reportError,
    clearError,
    resetCreateForm,
    setActionLoading,
  });
  const handleUpdate = useAccountAdminUpdateHandler({
    editingAccount,
    editDisplayName,
    editIsAdmin,
    loadAccounts,
    reportError,
    clearError,
    cancelEdit,
    setActionLoading,
  });
  const handleDelete = useAccountAdminDeleteHandler({
    currentUid,
    loadAccounts,
    reportError,
    clearError,
    setActionLoading,
  });

  return createAccountAdminActionHandlersResult({
    handleCreate,
    handleUpdate,
    handleDelete,
  });
};
