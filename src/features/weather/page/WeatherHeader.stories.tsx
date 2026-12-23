import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { WeatherHeader } from "./WeatherHeader";

const meta = {
  title: "Features/Weather/WeatherHeader",
  component: WeatherHeader,
  parameters: { layout: "padded" },
  args: {
    onUseCurrentLocation: fn(),
  },
} satisfies Meta<typeof WeatherHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    location: "東京都千代田区",
    isLocationLoading: false,
  },
};

export const Loading: Story = {
  args: {
    location: "取得中...",
    isLocationLoading: true,
  },
};

/** 「現在地を使用」ボタンをクリック → onUseCurrentLocation が呼ばれる */
export const ClickUseCurrentLocation: Story = {
  args: {
    location: "東京都千代田区",
    isLocationLoading: false,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const locationButton = canvas.getByRole("button", { name: "現在地を使用" });
    await userEvent.click(locationButton);
    expect(args.onUseCurrentLocation).toHaveBeenCalledOnce();
  },
};
