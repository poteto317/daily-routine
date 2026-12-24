const styles = {
  teal: {
    bar: "bg-teal-50 dark:bg-teal-100 border border-teal-200 dark:border-teal-300",
    text: "text-teal-700 dark:text-teal-800",
    button: "bg-teal-500 hover:bg-teal-600",
  },
  amber: {
    bar: "bg-amber-50 dark:bg-amber-100 border border-amber-200 dark:border-amber-300",
    text: "text-amber-700 dark:text-amber-800",
    button: "bg-amber-500 hover:bg-amber-600",
  },
};
type Props = {
  tone: keyof typeof styles;
  message: string;
  clearLabel: string;
  actionLabel: string;
  onClear: () => void;
  onAction: () => void;
};
export const TodoListCommandBar = ({
  tone,
  message,
  clearLabel,
  actionLabel,
  onClear,
  onAction,
}: Props) => {
  const style = styles[tone];
  return (
    <div
      className={`flex items-center justify-between gap-2 mb-4 p-3 ${style.bar} rounded-xl`}
    >
      <span className={`text-sm ${style.text} font-medium`}>{message}</span>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onClear}
          className="text-xs text-gray-500 dark:text-gray-600 hover:text-gray-700 dark:hover:text-gray-800 transition-colors"
        >
          {clearLabel}
        </button>
        <button
          type="button"
          onClick={onAction}
          className={`text-xs ${style.button} text-white px-3 py-1 rounded-lg font-medium transition-colors`}
        >
          {actionLabel}
        </button>
      </div>
    </div>
  );
};
