import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { AccountsTable } from "./AccountsTable";
import type { Account } from "./types";

const meta = {
  title: "Features/AccountAdmin/AccountsTable",
  component: AccountsTable,
  parameters: { layout: "padded" },
  args: {
    onStartEdit: fn(),
    onDelete: fn(),
  },
} satisfies Meta<typeof AccountsTable>;

export default meta;
type Story = StoryObj<typeof meta>;

const accounts: Account[] = [
  {
    uid: "uid-1",
    email: "admin@example.com",
    displayName: "管理者",
    isAdmin: true,
    isAnonymous: false,
    isTestUser: false,
    createdAt: "2026-01-01T00:00:00+09:00",
    updatedAt: "2026-01-01T00:00:00+09:00",
  },
  {
    uid: "uid-2",
    email: "user@example.com",
    displayName: "一般ユーザー",
    isAdmin: false,
    isAnonymous: false,
    isTestUser: false,
    createdAt: "2026-02-15T00:00:00+09:00",
    updatedAt: "2026-03-01T00:00:00+09:00",
  },
  {
    uid: "uid-3",
    email: "",
    displayName: "匿名ユーザー",
    isAdmin: false,
    isAnonymous: true,
    isTestUser: false,
    createdAt: "2026-04-10T00:00:00+09:00",
    updatedAt: "2026-04-10T00:00:00+09:00",
  },
  {
    uid: "uid-4",
    email: "test@example.com",
    displayName: "テストユーザー",
    isAdmin: false,
    isAnonymous: false,
    isTestUser: true,
    createdAt: "2026-01-01T00:00:00+09:00",
    updatedAt: "2026-01-01T00:00:00+09:00",
  },
];

export const WithAccounts: Story = {
  args: {
    accounts,
    busy: false,
    currentUid: "uid-1",
  },
};

export const Empty: Story = {
  args: {
    accounts: [],
    busy: false,
  },
};

export const Busy: Story = {
  args: {
    accounts,
    busy: true,
    currentUid: "uid-1",
  },
};

/** 編集ボタン（✏️）をクリック → onStartEdit が呼ばれる */
export const ClickEdit: Story = {
  args: { accounts, busy: false, currentUid: "uid-1" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const editButtons = canvas.getAllByRole("button", { name: "✏️" });
    await userEvent.click(editButtons[0]);
    expect(args.onStartEdit).toHaveBeenCalledWith(accounts[0]);
  },
};

/** 削除を押すと少し後に行が消え、フォーカスが見出しへ移る */
export const FocusAfterDelete: Story = {
  args: { accounts, busy: false, currentUid: "uid-1" },
  render: function Render(args) {
    const [rows, setRows] = useState(args.accounts);
    const [busy, setBusy] = useState(false);
    const handleDelete = async (account: Account) => {
      setBusy(true);
      await new Promise((resolve) => setTimeout(resolve, 100));
      setRows((prev) => prev.filter(({ uid }) => uid !== account.uid));
      setBusy(false);
    };
    return (
      <AccountsTable
        {...args}
        accounts={rows}
        busy={busy}
        onDelete={handleDelete}
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const deleteButton = canvas.getAllByRole("button", { name: "🗑️" })[1];
    await userEvent.click(deleteButton);
    expect(deleteButton).toHaveAttribute("aria-disabled", "true");
    expect(deleteButton).toHaveFocus();
    await waitFor(() =>
      expect(
        canvas.getByRole("heading", { name: "登録済みアカウント（3件）" }),
      ).toHaveFocus(),
    );
  },
};
