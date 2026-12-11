import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import type { BudgetCategory } from "@/types/routine";
import { BudgetExpenseForm } from "./BudgetExpenseForm";

const categories: BudgetCategory[] = [
  { id: "cat-lunch", name: "ランチ", createdAt: "2026-05-01T00:00:00+09:00" },
  { id: "cat-grocery", name: "食料品", createdAt: "2026-05-01T00:00:00+09:00" },
];

const meta = {
  title: "Features/Budget/BudgetExpenseForm",
  component: BudgetExpenseForm,
  parameters: {
    layout: "padded",
  },
  args: {
    categories,
    scrollRequestKey: 0,
    onAdd: fn(),
    onAmountChange: fn(),
    onCancel: fn(),
    onDateChange: fn(),
    onCategoryIdChange: fn(),
  },
} satisfies Meta<typeof BudgetExpenseForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {
    date: "2026-05-22",
    draft: { amount: "", categoryId: "" },
  },
};

export const WithAmount: Story = {
  args: {
    date: "2026-05-22",
    draft: { amount: "1500", categoryId: "" },
  },
};

export const WithAll: Story = {
  args: {
    date: "2026-05-22",
    draft: { amount: "850", categoryId: "cat-lunch" },
  },
};

export const ClickAdd: Story = {
  args: {
    date: "2026-05-22",
    draft: { amount: "1500", categoryId: "cat-grocery" },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const addButton = canvas.getByRole("button", { name: /追加|登録/ });
    await userEvent.click(addButton);
    expect(args.onAdd).toHaveBeenCalledOnce();
  },
};
