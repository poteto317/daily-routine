import type { Routine } from "@/types/routine";
import type { Decorator } from "@storybook/nextjs-vite";
import { DndContext } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";

export const createStoryRoutine = (): Routine => ({
  id: "r-1",
  title: "朝のストレッチ",
  startTime: "07:00",
  duration: 15,
  category: "health",
  daysOfWeek: [1, 2, 3, 4, 5],
  isCompleted: false,
  sortOrder: 0,
  createdAt: "2026-01-01T00:00:00+09:00",
  updatedAt: "2026-01-01T00:00:00+09:00",
});

export const withSortableContext: Decorator = (Story) => (
  <DndContext>
    <SortableContext items={["r-1"]} strategy={verticalListSortingStrategy}>
      <Story />
    </SortableContext>
  </DndContext>
);
