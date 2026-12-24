import { expect, userEvent, within } from "storybook/test";
import { DEFAULT_SETTINGS, saveSettings } from "@/features/settings/storage";

export const setupSwipeEdit = () => {
  saveSettings({ ...DEFAULT_SETTINGS, swipeAction: "edit" });
  return () => saveSettings(DEFAULT_SETTINGS);
};

export const checkEditButton = async (
  canvasElement: HTMLElement,
  onEdit: unknown,
) => {
  const canvas = within(canvasElement);
  const editButton = canvas.getByRole("button", { name: /編集/ });
  await userEvent.click(editButton);
  expect(onEdit).toHaveBeenCalledOnce();
};
