import type { ReactNode } from "react";
export const TodoItemPickerSection = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div className="px-3 py-1.5 border-t border-gray-100 dark:border-gray-600">
    <p className="text-xs text-gray-400 dark:text-gray-300 mb-1.5">{label}</p>
    {children}
  </div>
);
