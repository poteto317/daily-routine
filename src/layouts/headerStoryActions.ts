import { expect, userEvent, within } from "storybook/test";

export const checkMenuButton = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const menuButton = canvas.getByRole("button", { name: "メニュー" });
  await userEvent.click(menuButton);
  expect(canvas.getByRole("menu")).toBeTruthy();
};
