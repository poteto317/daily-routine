import {
  createStoryRoutine,
  withSortableContext,
} from "./routineStoryFixtures";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { setupSwipeEdit, checkEditButton } from "./routineStoryActions";
import { SortableRoutineItem } from "./SortableRoutineItem";

// isEditMode=true のとき内部で SortableRoutineEditModeItem → useSortable が使われるため
// DnD コンテキストが必要。isEditMode=false のときは不要だが decorator は無害。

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

export const ViewMode: Story = {
  args: { routine, isEditMode: false },
};

export const EditMode: Story = {
  args: { routine, isEditMode: true },
};

export const CompletedViewMode: Story = {
  args: { routine: { ...routine, isCompleted: true }, isEditMode: false },
};

export const CompletedEditMode: Story = {
  args: { routine: { ...routine, isCompleted: true }, isEditMode: true },
};

export const SwipeActionEdit: Story = {
  args: { routine, isEditMode: false },
  beforeEach: setupSwipeEdit,
};

export const ClickEditButton: Story = {
  args: { routine, isEditMode: true },
  play: ({ canvasElement, args }) =>
    checkEditButton(canvasElement, args.onEdit),
};
