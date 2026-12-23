import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { JournalCalendar } from "./JournalCalendar";

const meta = {
  title: "Features/Journal/JournalCalendar",
  component: JournalCalendar,
  args: {
    month: "2026-05",
    currentMonth: "2026-05",
    markedDates: new Set(["2026-05-07", "2026-05-12"]),
    selectedDate: "2026-05-12",
    onSelectDate: fn(),
    onChangeMonth: fn(),
  },
} satisfies Meta<typeof JournalCalendar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
