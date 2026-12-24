import { ACCOUNT_EDIT_SELF_DISABLED_LABEL } from "./helpers";
type Props = {
  displayName: string;
  isAdmin: boolean;
  disableAdmin?: boolean;
  actionLoading: boolean;
  namePlaceholder: string;
  adminLabel: string;
  submitLabel: string;
  cancelLabel: string;
  setDisplayName: (name: string) => void;
  setIsAdmin: (admin: boolean) => void;
  onCancel: () => void;
};
export const AccountFormFields = ({
  displayName,
  isAdmin,
  disableAdmin,
  actionLoading,
  namePlaceholder,
  adminLabel,
  submitLabel,
  cancelLabel,
  setDisplayName,
  setIsAdmin,
  onCancel,
}: Props) => (
  <>
    <input
      type="text"
      value={displayName}
      onChange={(e) => setDisplayName(e.target.value)}
      placeholder={namePlaceholder}
      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
    />
    <label className="flex items-center gap-2 text-sm text-gray-700">
      <input
        type="checkbox"
        checked={isAdmin}
        onChange={(e) => setIsAdmin(e.target.checked)}
        disabled={disableAdmin}
        className="rounded border-gray-300"
      />
      {adminLabel}
      {disableAdmin && (
        <span className="text-gray-400">
          {ACCOUNT_EDIT_SELF_DISABLED_LABEL}
        </span>
      )}
    </label>
    <div className="flex gap-2 pt-2">
      <button
        type="submit"
        disabled={actionLoading}
        className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50"
      >
        {submitLabel}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="px-4 py-2 text-sm rounded-lg border border-gray-300 bg-white"
      >
        {cancelLabel}
      </button>
    </div>
  </>
);
