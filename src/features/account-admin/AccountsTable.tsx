import { useRef } from "react";
import { AccountsTableRow } from "./AccountsTableRow";
import { type Account } from "./types";
import {
  ACCOUNT_TABLE_EMPTY_LABEL,
  ACCOUNT_TABLE_TITLE_PREFIX,
  ACCOUNT_TABLE_TITLE_SUFFIX,
} from "./helpers";

interface AccountsTableProps {
  accounts: Account[];
  /** 書き込みか読み直しの間。行の操作を止める */
  busy: boolean;
  currentUid?: string;
  onStartEdit: (account: Account) => void;
  onDelete: (account: Account) => Promise<void>;
}

export const AccountsTable = ({
  accounts,
  busy,
  currentUid,
  onDelete,
  onStartEdit,
}: AccountsTableProps) => {
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
        <h2
          ref={titleRef}
          tabIndex={-1}
          className="text-base font-bold text-gray-800"
        >
          {ACCOUNT_TABLE_TITLE_PREFIX}
          {accounts.length}
          {ACCOUNT_TABLE_TITLE_SUFFIX}
        </h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <tbody>
            {accounts.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                  {ACCOUNT_TABLE_EMPTY_LABEL}
                </td>
              </tr>
            ) : (
              accounts.map((account) => (
                <AccountsTableRow
                  key={account.uid}
                  account={account}
                  busy={busy}
                  currentUid={currentUid}
                  focusFallbackRef={titleRef}
                  onStartEdit={onStartEdit}
                  onDelete={onDelete}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
