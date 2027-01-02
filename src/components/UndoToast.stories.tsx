import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { clearUndoOffer, type UndoResult } from "@/lib/undo";
import { offerUndo } from "@/lib/undo/undoOffer";
import { UndoToast } from "./UndoToast";

const show =
  (message: string, result: UndoResult = "restored") =>
  () => {
    offerUndo({ message, undo: () => result });
    return () => clearUndoOffer();
  };

const meta = {
  title: "Components/UndoToast",
  component: UndoToast,
  parameters: { layout: "fullscreen" },
  beforeEach: show("「朝のストレッチ」を削除しました"),
} satisfies Meta<typeof UndoToast>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** 長い名前は 3 行で省略する */
export const LongName: Story = {
  beforeEach: show(`「${"とても長い名前の".repeat(20)}項目」を削除しました`),
};

/** 後から変更されていて、戻さなかったとき */
export const Superseded: Story = {
  beforeEach: show("2027-01-02の記録を削除しました", "superseded"),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "元に戻す" }));
    await expect(
      canvas.getByText("後から変更されているため、元に戻しませんでした。"),
    ).toBeVisible();
  },
};
