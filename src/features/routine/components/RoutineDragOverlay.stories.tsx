import { createStoryRoutine } from "./routineStoryFixtures";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { Routine } from "@/types/routine";
import { RoutineDragOverlay } from "./RoutineDragOverlay";

const meta = {
  title: "Features/Routine/RoutineDragOverlay",
  component: RoutineDragOverlay,
  parameters: { layout: "padded" },
} satisfies Meta<typeof RoutineDragOverlay>;

export default meta;
type Story = StoryObj<typeof meta>;

const routine = createStoryRoutine();

const completedRoutine: Routine = {
  ...routine,
  id: "r-2",
  title: "英語学習",
  startTime: "06:30",
  duration: 20,
  category: "study",
  isCompleted: true,
};

export const Default: Story = {
  args: { routine },
};

export const Completed: Story = {
  args: { routine: completedRoutine },
};

export const NoRoutine: Story = {
  args: { routine: null },
};

export const LongTitle: Story = {
  args: {
    routine: {
      ...routine,
      title:
        "とても長いタイトルのルーティンがドラッグ中に表示される場合の確認用",
    },
  },
};
