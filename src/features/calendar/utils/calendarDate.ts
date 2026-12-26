export const toMonthDate = (year: number, month: number): Date => {
  return new Date(year, month - 1, 1);
};

export const getFirstDayOfMonth = (year: number, month: number): number => {
  return new Date(year, month - 1, 1).getDay();
};
