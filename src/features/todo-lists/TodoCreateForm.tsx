import type { ReactNode, RefObject } from "react";
import { isImeComposingKeyDown } from "@/lib/isImeComposingKeyDown";
import { useDismissKeyboardOnSubmit } from "@/hooks/useDismissKeyboardOnSubmit";

type Props = {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  onCreateAction: () => void;
  onCancelAction: () => void;
  canSubmit: boolean;
  labels: { createTitle: string; createButton: string; cancelButton: string };
  placeholder: string;
  children?: ReactNode;
};

export const TodoCreateForm = ({
  inputRef,
  value,
  onChange,
  onCreateAction,
  onCancelAction,
  canSubmit,
  labels,
  placeholder,
  children,
}: Props) => {
  const { handleSubmit } = useDismissKeyboardOnSubmit({
    canSubmit,
    onSubmit: onCreateAction,
  });

  return (
    <div className="mb-4 p-4 bg-teal-50 dark:bg-gray-700 border border-teal-200 dark:border-gray-500 rounded-xl">
      <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-3">
        {labels.createTitle}
      </p>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !isImeComposingKeyDown(e)) {
            handleSubmit();
          }
          if (e.key === "Escape") {
            onCancelAction();
          }
        }}
        placeholder={placeholder}
        className="w-full text-sm px-3 py-2 border border-gray-300 dark:border-gray-500 rounded-lg dark:bg-gray-600 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-400 mb-3"
      />
      {children}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="text-sm bg-teal-500 hover:bg-teal-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg font-medium transition-colors"
        >
          {labels.createButton}
        </button>
        <button
          type="button"
          onClick={onCancelAction}
          className="text-sm text-gray-500 hover:text-gray-700 dark:text-gray-300 px-3 py-2"
        >
          {labels.cancelButton}
        </button>
      </div>
    </div>
  );
};
