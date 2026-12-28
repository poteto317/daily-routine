import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { AndroidGuide } from "./AndroidGuide";

const meta = {
  title: "Features/Settings/AndroidGuide",
  component: AndroidGuide,
  parameters: { layout: "padded" },
} satisfies Meta<typeof AndroidGuide>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Expanded: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText("Android 版の使い方"));
    await expect(canvas.getByRole("list")).toBeVisible();
  },
};
