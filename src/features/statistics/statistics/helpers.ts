export const calculateRate = (completed: number, total: number) =>
  total > 0 ? (completed / total) * 100 : 0;
