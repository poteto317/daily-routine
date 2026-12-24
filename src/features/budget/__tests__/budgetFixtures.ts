export const createMonthlyAllowance = () => ({
  totalIncome: 300000,
  totalFixed: 80000,
  totalVariable: 30000,
  totalExpenseItems: 110000,
  allowance: 190000,
});

export const createMonthState = () => ({
  currentDate: new Date("2026-03-07T00:00:00.000Z"),
  currentMonth: "2026-03",
  expenseDate: "2026-03-07",
  expenses: [
    {
      id: "e1",
      date: "2026-03-06",
      amount: 1200,
      createdAt: "2026-03-06T00:00:00.000Z",
    },
  ],
  goToCurrentMonth: jest.fn(),
  goToNextMonth: jest.fn(),
  goToPreviousMonth: jest.fn(),
  setExpenseDate: jest.fn(),
  setExpenses: jest.fn(),
});

export const createVariableItem = () => ({
  id: "expense-2",
  name: "食費",
  amount: 30000,
  kind: "variable" as const,
  createdAt: "2026-05-01T00:00:00.000Z",
});

export const createFixedItem = () => ({
  id: "expense-1",
  name: "家賃",
  amount: 80000,
  kind: "fixed" as const,
  createdAt: "2026-05-01T00:00:00.000Z",
});

export const createExpenseCategories = () => [
  { id: "cat-lunch", name: "ランチ", createdAt: "2026-05-01T00:00:00.000Z" },
  { id: "cat-book", name: "書籍", createdAt: "2026-05-01T00:00:00.000Z" },
];

export const createExpenseItem = () => ({
  id: "expense-1",
  name: "家賃",
  amount: 80000,
  kind: "fixed" as const,
  createdAt: "2026-05-01T00:00:00.000Z",
});
