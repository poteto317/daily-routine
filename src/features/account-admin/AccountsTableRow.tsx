import { useRef, type RefObject } from "react";
import { useFocusFallbackOnRemove } from "@/hooks/useFocusFallbackOnRemove";
import { isAccountSelf } from "./accountUtils";
import {
  getAccountCreatedDateLabel,
  getAccountDisplayNameLabel,
  getAccountEmailLabel,
  getAccountRoleLabel,
  getAccountRowClassName,
  getAccountTypeLabel,
} from "./displayHelpers";
import {
  ACCOUNT_TABLE_DELETE_LABEL,
  ACCOUNT_TABLE_EDIT_LABEL,
} from "./helpers";
import type { Account } from "./types";

interface AccountsTableRowProps {
  account: Account;
  /** 書き込みか読み直しの間。押しても何もしない */
  busy: boolean;
  currentUid?: string;
  /** 削除で行が消えたときに、フォーカスを移す先 */
  focusFallbackRef: RefObject<HTMLElement | null>;
  onStartEdit: (account: Account) => void;
  onDelete: (account: Account) => Promise<void>;
}

export const AccountsTableRow = ({
  account,
  busy,
  currentUid,
  focusFallbackRef,
  onDelete,
  onStartEdit,
}: AccountsTableRowProps) => {
  const rowRef = useRef<HTMLTableRowElement>(null);
  useFocusFallbackOnRemove(rowRef, focusFallbackRef);

  // disabled にすると押したボタンからフォーカスが外れるので、aria-disabled にして処理でも止める
  const handleEdit = () => {
    if (!busy) onStartEdit(account);
  };
  const handleDelete = () => {
    if (!busy) void onDelete(account);
  };

  return (
    <tr
      ref={rowRef}
      className={getAccountRowClassName(account.uid, currentUid)}
    >
      <td className="px-4 py-3 text-gray-800">
        {getAccountEmailLabel(account.email)}
      </td>
      <td className="px-4 py-3 text-gray-600">
        {getAccountDisplayNameLabel(account.displayName)}
      </td>
      <td className="px-4 py-3 text-center">
        {getAccountRoleLabel(account.isAdmin)}
      </td>
      <td className="px-4 py-3 text-center">{getAccountTypeLabel(account)}</td>
      <td className="px-4 py-3 text-xs text-gray-500">
        {getAccountCreatedDateLabel(account.createdAt)}
      </td>
      <td className="px-4 py-3 text-center">
        <div className="flex items-center justify-center gap-1">
          <button
            onClick={handleEdit}
            aria-disabled={busy}
            className="px-2 py-1 text-xs rounded bg-gray-100 text-gray-700 aria-disabled:opacity-30"
          >
            {ACCOUNT_TABLE_EDIT_LABEL}
          </button>
          <button
            onClick={handleDelete}
            disabled={isAccountSelf(account.uid, currentUid)}
            aria-disabled={busy}
            className="px-2 py-1 text-xs rounded bg-red-50 text-red-600 disabled:opacity-30 aria-disabled:opacity-30"
          >
            {ACCOUNT_TABLE_DELETE_LABEL}
          </button>
        </div>
      </td>
    </tr>
  );
};
