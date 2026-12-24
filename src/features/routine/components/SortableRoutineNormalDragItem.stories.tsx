import {
  createStoryRoutine,
  withSortableContext,
} from "./routineStoryFixtures";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { SortableRoutineNormalDragItem } from "./SortableRoutineNormalDragItem";

const meta = {
  title: "Features/Routine/SortableRoutineNormalDragItem",
  component: SortableRoutineNormalDragItem,
  parameters: { layout: "padded" },
  decorators: [withSortableContext],
  args: {
    onToggleAction: fn(),
    isDragActive: false,
  },
} satisfies Meta<typeof SortableRoutineNormalDragItem>;

export default meta;
type Story = StoryObj<typeof meta>;

const routine = createStoryRoutine();

export const Default: Story = {
  args: { routine, isDragActive: false },
};

export const Completed: Story = {
  args: { routine: { ...routine, isCompleted: true }, isDragActive: false },
};

export const DragActive: Story = {
  args: { routine, isDragActive: true },
};

export const ClickToToggle: Story = {
  args: { routine, isDragActive: false },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByText("朝のストレッチ");
    await userEvent.click(card);
    expect(args.onToggleAction).toHaveBeenCalledWith("r-1");
  },
};

export const NoToggleWhileDragging: Story = {
  args: { routine, isDragActive: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByText("朝のストレッチ");
    await userEvent.click(card);
    expect(args.onToggleAction).not.toHaveBeenCalled();
  },
};
