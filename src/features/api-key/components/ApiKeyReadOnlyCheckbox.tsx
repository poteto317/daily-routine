import texts from "../locales/ja.json";

type Props = {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
};

/** 次に発行するキーを読み取り専用にするかの選択 */
export const ApiKeyReadOnlyCheckbox = ({
  checked,
  disabled,
  onChange,
}: Props) => (
  <label className="mb-3 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-800">
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
      className="h-4 w-4"
    />
    {texts.readOnlyLabel}
  </label>
);
