import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { WeatherRefreshBanner } from "./WeatherRefreshBanner";

const meta = {
  title: "Features/Weather/WeatherRefreshBanner",
  component: WeatherRefreshBanner,
  parameters: { layout: "padded" },
  args: { onRefresh: fn(), focusFallbackRef: { current: null } },
} satisfies Meta<typeof WeatherRefreshBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 更新中はボタンを押しても何もしない */
export const Refreshing: Story = {
  args: { status: "refreshing" },
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button");
    await userEvent.click(button);
    expect(args.onRefresh).not.toHaveBeenCalled();
  },
};

export const Failed: Story = {
  args: { status: "failed" },
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button");
    await userEvent.click(button);
    expect(args.onRefresh).toHaveBeenCalledOnce();
  },
};
