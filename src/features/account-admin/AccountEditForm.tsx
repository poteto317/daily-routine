import { AccountFormFields } from "./AccountFormFields";
import { isAccountSelf } from "./accountUtils";
import { type Account } from "./types";
import {
  ACCOUNT_EDIT_ADMIN_LABEL,
  ACCOUNT_EDIT_CANCEL_LABEL,
  ACCOUNT_EDIT_NAME_PLACEHOLDER,
  ACCOUNT_EDIT_SUBMIT_LABEL,
  ACCOUNT_EDIT_SUBMIT_LOADING_LABEL,
  ACCOUNT_EDIT_TITLE_PREFIX,
} from "./helpers";

interface AccountEditFormProps {
  actionLoading: boolean;
  currentUid?: string;
  editingAccount: Account;
  editDisplayName: string;
  editIsAdmin: boolean;
  onSubmit: (e: React.FormEvent) => Promise<void>;
  onCancel: () => void;
  setEditDisplayName: (value: string) => void;
  setEditIsAdmin: (value: boolean) => void;
}

export const AccountEditForm = ({
  actionLoading,
  currentUid,
  editingAccount,
  editDisplayName,
  editIsAdmin,
  onCancel,
  onSubmit,
  setEditDisplayName,
  setEditIsAdmin,
}: AccountEditFormProps) => {
  const isSelf = isAccountSelf(editingAccount.uid, currentUid);

  return (
    <div className="mb-6 bg-white rounded-xl shadow-sm border border-blue-200 p-6">
      <h2 className="text-lg font-bold text-gray-800 mb-4">
        {ACCOUNT_EDIT_TITLE_PREFIX} {editingAccount.email}
      </h2>
      <p className="mb-4 wrap-anywhere text-xs text-gray-600">
        UID {editingAccount.uid}
      </p>
      <form onSubmit={onSubmit} className="space-y-4">
        <AccountFormFields
          disableAdmin={isSelf}
          namePlaceholder={ACCOUNT_EDIT_NAME_PLACEHOLDER}
          adminLabel={ACCOUNT_EDIT_ADMIN_LABEL}
          displayName={editDisplayName}
          isAdmin={editIsAdmin}
          setDisplayName={setEditDisplayName}
          setIsAdmin={setEditIsAdmin}
          actionLoading={actionLoading}
          onCancel={onCancel}
          submitLabel={
            actionLoading
              ? ACCOUNT_EDIT_SUBMIT_LOADING_LABEL
              : ACCOUNT_EDIT_SUBMIT_LABEL
          }
          cancelLabel={ACCOUNT_EDIT_CANCEL_LABEL}
        />
      </form>
    </div>
  );
};
