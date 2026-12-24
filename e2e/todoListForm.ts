import type { Page } from "./fixtures";
import { navigateViaMenu } from "./helpers";

export const openTodoListForm = async (page: Page) => {
  await navigateViaMenu(page, "Todoリスト管理");
  await page.getByRole("button", { name: "＋ 新しいリストを追加" }).click();
  return page.getByPlaceholder("リストのタイトル");
};

/** 保存が失敗するシナリオもあるため、結果の確認は呼び出し側で行う。 */
export const submitTodoList = async (page: Page, title: string) => {
  const input = await openTodoListForm(page);
  await input.fill(title);
  await page.getByRole("button", { name: "作成" }).click();
};
