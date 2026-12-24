const submitColors = {
  amber: "bg-amber-600 hover:bg-amber-700",
  purple: "bg-purple-600 hover:bg-purple-700",
  green: "bg-green-600 hover:bg-green-700",
};
type Props = {
  tone: keyof typeof submitColors;
  submitLabel: string;
  cancelLabel: string;
  onSubmit: () => void;
  onCancel: () => void;
};
export const EntryFormActions = ({
  tone,
  submitLabel,
  cancelLabel,
  onSubmit,
  onCancel,
}: Props) => (
  <div className="flex gap-3">
    <button
      onClick={onSubmit}
      className={`flex-1 px-4 py-2 text-white rounded-lg transition-colors font-medium ${submitColors[tone]}`}
    >
      {submitLabel}
    </button>
    <button
      onClick={onCancel}
      className="px-4 py-2 bg-gray-300 dark:bg-gray-400 text-gray-700 dark:text-gray-900 rounded-lg hover:bg-gray-400 dark:hover:bg-gray-500 transition-colors font-medium"
    >
      {cancelLabel}
    </button>
  </div>
);
