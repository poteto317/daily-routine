import { expect, type Page } from "./fixtures";
export const startRoutine = async (page: Page, title: string) => {
  await page
    .getByRole("button", { name: "ルーティンを追加", exact: true })
    .click();
  await page.getByPlaceholder("例: 朝のストレッチ").fill(title);
};

export const submitRoutine = async (page: Page, title: string) => {
  await page.getByRole("button", { name: "追加", exact: true }).click();
  await expect(page.getByText(title)).toBeVisible();
};
