import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { TodoItemTitleArea } from "./TodoItemTitleArea";

const meta = {
  title: "Features/TodoLists/TodoItemTitleArea",
  component: TodoItemTitleArea,
  parameters: {
    layout: "padded",
  },
  args: {
    isSelected: false,
    onToggleAction: fn(),
    onLongPressAction: fn(),
    onCommitEditAction: fn(),
    onCancelEditAction: fn(),
    onChangeTitleAction: fn(),
  },
} satisfies Meta<typeof TodoItemTitleArea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    itemId: "item-1",
    title: "牛乳を買う",
    isCompleted: false,
    isEditing: false,
    readEditingTitleAction: () => "",
    isDragActive: false,
  },
};

export const Completed: Story = {
  args: {
    itemId: "item-1",
    title: "牛乳を買う",
    isCompleted: true,
    isEditing: false,
    readEditingTitleAction: () => "",
    isDragActive: false,
  },
};

export const Editing: Story = {
  args: {
    itemId: "item-1",
    title: "牛乳を買う",
    isCompleted: false,
    isEditing: true,
    readEditingTitleAction: () => "牛乳を買う",
    isDragActive: false,
  },
};

export const EditingEmpty: Story = {
  args: {
    itemId: "item-1",
    title: "牛乳を買う",
    isCompleted: false,
    isEditing: true,
    readEditingTitleAction: () => "",
    isDragActive: false,
  },
};

export const DragActive: Story = {
  args: {
    itemId: "item-1",
    title: "ドラッグ中のアイテム",
    isCompleted: false,
    isEditing: false,
    readEditingTitleAction: () => "",
    isDragActive: true,
  },
};

export const ClickToToggle: Story = {
  args: {
    itemId: "item-1",
    title: "牛乳を買う",
    isCompleted: false,
    isEditing: false,
    readEditingTitleAction: () => "",
    isDragActive: false,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", {
      name: "「牛乳を買う」を完了にする",
    });
    await userEvent.click(button);
    expect(args.onToggleAction).toHaveBeenCalledOnce();
  },
};

export const TypeAndSubmit: Story = {
  args: {
    itemId: "item-1",
    title: "牛乳を買う",
    isCompleted: false,
    isEditing: true,
    readEditingTitleAction: () => "牛乳を買う",
    isDragActive: false,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByRole("textbox");
    await userEvent.clear(input);
    await userEvent.type(input, "卵を買う");
    await userEvent.keyboard("{Enter}");
    expect(args.onCommitEditAction).toHaveBeenCalledOnce();
  },
};

export const EscapeToCancel: Story = {
  args: {
    itemId: "item-1",
    title: "牛乳を買う",
    isCompleted: false,
    isEditing: true,
    readEditingTitleAction: () => "変更中...",
    isDragActive: false,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByRole("textbox");
    await userEvent.click(input);
    await userEvent.keyboard("{Escape}");
    expect(args.onCancelEditAction).toHaveBeenCalledOnce();
  },
};
