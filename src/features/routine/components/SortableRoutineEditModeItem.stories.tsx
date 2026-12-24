import {
  createStoryRoutine,
  withSortableContext,
} from "./routineStoryFixtures";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { SortableRoutineEditModeItem } from "./SortableRoutineEditModeItem";

const meta = {
  title: "Features/Routine/SortableRoutineEditModeItem",
  component: SortableRoutineEditModeItem,
  parameters: { layout: "padded" },
  decorators: [withSortableContext],
  args: {
    onEditAction: fn(),
    onDeleteAction: fn(),
    onSwipeAction: fn(),
    swipeActionType: "delete",
  },
} satisfies Meta<typeof SortableRoutineEditModeItem>;

export default meta;
type Story = StoryObj<typeof meta>;

const routine = createStoryRoutine();

export const Default: Story = {
  args: { routine, swipeActionType: "delete" },
};

export const Completed: Story = {
  args: {
    routine: { ...routine, isCompleted: true },
    swipeActionType: "delete",
  },
};

export const SwipeEdit: Story = {
  args: { routine, swipeActionType: "edit" },
};

export const ClickEdit: Story = {
  args: { routine, swipeActionType: "delete" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const editButton = canvas.getByRole("button", { name: /編集/ });
    await userEvent.click(editButton);
    expect(args.onEditAction).toHaveBeenCalledOnce();
  },
};

export const ClickDelete: Story = {
  args: { routine, swipeActionType: "delete" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const deleteButton = canvas.getByRole("button", { name: /削除/ });
    await userEvent.click(deleteButton);
    expect(args.onDeleteAction).toHaveBeenCalledOnce();
  },
};
