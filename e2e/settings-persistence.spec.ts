import { expect, test } from "./fixtures";
import { loginAnonymously, navigateViaMenu } from "./helpers";

test.describe("設定の永続化", () => {
  test("ポモドーロの集中時間を変更するとリロード後も保持される", async ({
    page,
  }) => {
    await loginAnonymously(page);
    await navigateViaMenu(page, "設定");

    // locator は遅延評価されるため、リロードを挟んでも同じものを使い回せる
    const focusInput = page
      .locator("div")
      .filter({ hasText: /^集中時間（分）/ })
      .locator('input[type="number"]')
      .first();

    await expect(focusInput).toHaveValue("25");

    // 保存ボタンなしで即時保存される仕様
    await focusInput.fill("40");
    await focusInput.blur();

    // リロードしても保存済みの値が復元される
    // （表示中のページも永続化されるため、リロード後も設定画面のまま）
    await page.reload();

    await expect(focusInput).toHaveValue("40");
  });
});

test.describe("OS がダークの端末でのテーマ", () => {
  test.use({ colorScheme: "dark" });

  test("ダークで開いた後にライトへ替えると、すぐに背景が明るくなる", async ({
    page,
  }) => {
    await loginAnonymously(page);
    await navigateViaMenu(page, "設定");

    const readBackground = () =>
      page
        .locator("html")
        .evaluate((html) =>
          getComputedStyle(html).getPropertyValue("--background").trim(),
        );
    const light = await readBackground();

    await page.getByText("ダークモード", { exact: true }).click();
    await expect.poll(readBackground).not.toBe(light);
    // ダークで開き直した状態から替える（ライトで開いた画面では不具合が出ない）
    await page.reload();
    await expect(page.getByText("ライトモード", { exact: true })).toBeVisible();
    expect(await readBackground()).not.toBe(light);

    await page.getByText("ライトモード", { exact: true }).click();
    await expect.poll(readBackground).toBe(light);
  });
});
