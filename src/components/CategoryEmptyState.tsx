export const CategoryEmptyState = ({
  emptyMessage,
  emptyDescription,
}: {
  emptyMessage: string;
  emptyDescription: string;
}) => (
  <div className="text-center py-12 text-gray-400 dark:text-gray-500">
    <p className="text-3xl mb-2">🏷️</p>
    <p className="text-sm font-medium">{emptyMessage}</p>
    <p className="text-xs mt-1">{emptyDescription}</p>
  </div>
);
