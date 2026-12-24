import { isImeComposingKeyDown } from "@/lib/isImeComposingKeyDown";
import { useDismissKeyboardOnSubmit } from "@/hooks/useDismissKeyboardOnSubmit";
import { normalizeCategoryName } from "@/lib/normalizeCategoryName";
import type { KeyboardEventHandler, ReactNode } from "react";

export type BudgetNameFormProps = {
  inputRef: React.RefObject<HTMLInputElement | null>;
  nameInput: string;
  onChangeName: (value: string) => void;
  onCreate: () => void;
  onCancel: () => void;
};

type Props = BudgetNameFormProps & {
  labels: {
    createTitle: string;
    namePlaceholder: string;
    nameLabel?: string;
    createButton: string;
    cancelButton: string;
  };
  renderFields?: (
    onKeyDown: KeyboardEventHandler<HTMLInputElement>,
  ) => ReactNode;
};

export const BudgetNameForm = ({
  inputRef,
  nameInput,
  onChangeName,
  onCreate,
  onCancel,
  labels,
  renderFields,
}: Props) => {
  // 空判定はハンドラ側と同じ正規化ヘルパーに委ね、判定方法が分岐しないようにする
  const canSubmit = normalizeCategoryName(nameInput) !== null;
  const { handleSubmit } = useDismissKeyboardOnSubmit({
    canSubmit,
    onSubmit: onCreate,
  });

  const onKeyDown: KeyboardEventHandler<HTMLInputElement> = (event) => {
    if (event.key === "Enter" && !isImeComposingKeyDown(event)) handleSubmit();
    if (event.key === "Escape") onCancel();
  };

  return (
    <div className="mb-4 p-4 bg-blue-50 dark:bg-gray-200 border border-blue-200 dark:border-gray-400 rounded-xl">
      <p className="text-sm font-medium text-gray-700 dark:text-gray-900 mb-3">
        {labels.createTitle}
      </p>
      <input
        ref={inputRef}
        type="text"
        value={nameInput}
        onChange={(e) => onChangeName(e.target.value)}
        onKeyDown={onKeyDown}
        aria-label={labels.nameLabel}
        placeholder={labels.namePlaceholder}
        className="w-full text-sm px-3 py-2 border border-gray-300 dark:border-gray-400 rounded-lg bg-white dark:bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-400 mb-3"
      />
      {renderFields?.(onKeyDown)}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="text-sm bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg font-medium transition-colors"
        >
          {labels.createButton}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm text-gray-500 hover:text-gray-700 dark:text-gray-600 px-3 py-2"
        >
          {labels.cancelButton}
        </button>
      </div>
    </div>
  );
};
