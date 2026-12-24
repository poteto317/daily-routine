import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { WorkTrackerSessionHistory } from "./WorkTrackerSessionHistory";
import { sampleWorkSessions } from "../__fixtures__/workSessionFixtures";

const sessions = sampleWorkSessions.map((session) => ({ ...session }));

const meta = {
  title: "Features/WorkTracker/WorkTrackerSessionHistory",
  component: WorkTrackerSessionHistory,
  parameters: {
    layout: "padded",
  },
  args: {
    sessionsByTemplate: new Map(),
    onDeleteSession: fn(),
  },
} satisfies Meta<typeof WorkTrackerSessionHistory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: { sessions: [] },
};

export const SingleSession: Story = {
  args: { sessions: [sessions[0]] },
};

export const MultipleSessions: Story = {
  args: { sessions },
};

/** 削除ボタンをクリック → onDeleteSession が呼ばれる */
export const ClickDelete: Story = {
  args: { sessions: [sessions[0]] },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const deleteButton = canvas.getByRole("button", { name: "削除" });
    await userEvent.click(deleteButton);
    expect(args.onDeleteSession).toHaveBeenCalledWith(sessions[0].id);
  },
};
