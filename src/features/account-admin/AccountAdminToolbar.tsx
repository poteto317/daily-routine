import { ACCOUNT_ADMIN_TOOLBAR_TEXT } from "./helpers";

interface AccountAdminToolbarProps {
  /** 書き込みか読み直しの間。「更新」を押しても何もしない */
  busy: boolean;
  refreshing: boolean;
  onToggleCreateForm: () => void;
  onRefresh: () => Promise<void>;
}

export const AccountAdminToolbar = ({
  busy,
  onRefresh,
  onToggleCreateForm,
  refreshing,
}: AccountAdminToolbarProps) => {
  // disabled にすると押したボタンからフォーカスが外れるので、aria-disabled にして処理でも止める
  const handleRefresh = () => {
    if (!busy) void onRefresh();
  };

  return (
    <div className="mb-4 flex flex-wrap gap-2">
      <p role="status" className="sr-only">
        {refreshing && ACCOUNT_ADMIN_TOOLBAR_TEXT.refreshing}
      </p>
      <button
        onClick={onToggleCreateForm}
        className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors font-medium"
      >
        {ACCOUNT_ADMIN_TOOLBAR_TEXT.createAccount}
      </button>
      <button
        onClick={handleRefresh}
        aria-disabled={busy}
        className="px-4 py-2 text-sm rounded-lg border border-gray-300 bg-white hover:bg-gray-50 transition-colors aria-disabled:opacity-50"
      >
        {refreshing
          ? ACCOUNT_ADMIN_TOOLBAR_TEXT.refreshing
          : ACCOUNT_ADMIN_TOOLBAR_TEXT.refresh}
      </button>
    </div>
  );
};
