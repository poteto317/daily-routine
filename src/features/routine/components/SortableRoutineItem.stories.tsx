import {
  createStoryRoutine,
  withSortableContext,
} from "./routineStoryFixtures";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { setupSwipeEdit, checkEditButton } from "./routineStoryActions";
import { SortableRoutineItem } from "./SortableRoutineItem";

// 内部で SortableRoutineEditModeItem → useSortable が使われるため、DnD コンテキストが必要。

const meta = {
  title: "Features/Routine/SortableRoutineItem",
  component: SortableRoutineItem,
  parameters: { layout: "padded" },
  decorators: [withSortableContext],
  args: {
    onToggle: fn(),
    onEdit: fn(),
    onDelete: fn(),
  },
} satisfies Meta<typeof SortableRoutineItem>;

export default meta;
type Story = StoryObj<typeof meta>;

const routine = createStoryRoutine();

export const Default: Story = {
  args: { routine },
};

export const Completed: Story = {
  args: { routine: { ...routine, isCompleted: true } },
};

export const SwipeActionEdit: Story = {
  args: { routine },
  beforeEach: setupSwipeEdit,
};

export const ClickEditButton: Story = {
  args: { routine },
  play: ({ canvasElement, args }) =>
    checkEditButton(canvasElement, args.onEdit),
};
