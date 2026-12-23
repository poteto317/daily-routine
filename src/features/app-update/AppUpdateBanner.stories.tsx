import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { AppUpdateBanner } from "./AppUpdateBanner";

const meta = {
  title: "Features/AppUpdate/AppUpdateBanner",
  component: AppUpdateBanner,
  parameters: {
    layout: "fullscreen",
  },
  args: {
    status: "available",
    onUpdate: fn(),
    onDismiss: fn(),
  },
} satisfies Meta<typeof AppUpdateBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 新しい版がある場合 */
export const Available: Story = {};

/** 通信できず、更新できなかった場合 */
export const Failed: Story = {
  args: {
    status: "failed",
  },
};

/** 「更新」をクリック → onUpdate だけが呼ばれる */
export const ClickUpdate: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "更新" }));
    expect(args.onUpdate).toHaveBeenCalledOnce();
    expect(args.onDismiss).not.toHaveBeenCalled();
  },
};
