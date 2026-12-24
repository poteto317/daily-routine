import { createStoryRoutine } from "./routineStoryFixtures";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { setupSwipeEdit, checkEditButton } from "./routineStoryActions";
import { RoutineItem } from "./RoutineItem";

// RoutineItem は useSwipeActionSetting() で設定を読む。localStorage が空のときは
// DEFAULT_SETTINGS の値になるため、追加モックなしで描画可能。swipeAction バリエーションのみ beforeEach で設定する。

const meta = {
  title: "Features/Routine/RoutineItem",
  component: RoutineItem,
  parameters: { layout: "padded" },
  args: {
    onToggle: fn(),
    onEdit: fn(),
    onDelete: fn(),
    isEditMode: false,
  },
} satisfies Meta<typeof RoutineItem>;

export default meta;
type Story = StoryObj<typeof meta>;

const routine = createStoryRoutine();

export const Default: Story = {
  args: { routine, isEditMode: false },
};

export const Completed: Story = {
  args: { routine: { ...routine, isCompleted: true }, isEditMode: false },
};

export const EditMode: Story = {
  args: { routine, isEditMode: true },
};

export const SwipeActionEdit: Story = {
  args: { routine, isEditMode: false },
  beforeEach: setupSwipeEdit,
};

export const ClickToggle: Story = {
  args: { routine, isEditMode: false },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByText("朝のストレッチ");
    await userEvent.click(card);
    expect(args.onToggle).toHaveBeenCalledWith("r-1");
  },
};

export const ClickEditButton: Story = {
  args: { routine, isEditMode: true },
  play: ({ canvasElement, args }) =>
    checkEditButton(canvasElement, args.onEdit),
};

export const ClickDeleteButton: Story = {
  args: { routine, isEditMode: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const deleteButton = canvas.getByRole("button", { name: /削除/ });
    await userEvent.click(deleteButton);
    expect(args.onDelete).toHaveBeenCalledWith("r-1");
  },
};
