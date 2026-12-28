import { expect, test } from "./fixtures";
import { loginAnonymously, navigateViaMenu } from "./helpers";

test.use({ viewport: { width: 320, height: 740 }, serviceWorkers: "block" });

test("Android 版の手順と公開中の版をスマホ幅で確認できる", async ({ page }) => {
  await loginAnonymously(page);
  await navigateViaMenu(page, "設定");
  const guide = page
    .locator("details")
    .filter({ hasText: "Android 版の使い方" });
  const title = guide.locator("summary");
  const version = await page.request.get("/android-version.json");
  expect(version.ok()).toBe(true);
  await expect(title).toContainText(`v${(await version.json()).versionName}`);
  const steps = guide.getByRole("listitem");
  await expect(steps).toHaveCount(0);
  await title.focus();
  await page.keyboard.press("Enter");
  await expect(steps).toHaveCount(4);
  await expect(steps.nth(1)).toContainText("最新に同期");
  await expect(steps.last()).toContainText("APK を配布していません");
  await expect(guide.locator("a")).toHaveCount(0);
  expect(await guide.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await title.click();
  await expect(steps).toHaveCount(0);
});

test("スマホ幅の設定で表示中の版を保ったまま、更新の有無を再確認できる", async ({
  page,
}) => {
  await loginAnonymously(page);
  await navigateViaMenu(page, "設定");
  const section = page.getByRole("region", { name: "現在のバージョン" });
  const status = section.getByRole("status");
  const check = section.getByRole("button", { name: "更新を確認" });
  await expect(status).toHaveText("最新版です");

  const response = await page.request.get("/api/version");
  expect(response.ok()).toBe(true);
  const { version } = await response.json();
  expect(version).toBeTruthy();
  await expect(section.locator("code")).toHaveText(version);
  expect(await section.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );

  await page.route(
    "**/api/version",
    (route) => route.fulfill({ json: { version: `${version}-next` } }),
    { times: 1 },
  );
  await check.click();
  await expect(status).toHaveText("新しいバージョンがあります");
  await expect(section.locator("code")).toHaveText(version);
  await page.getByRole("button", { name: "あとで", exact: true }).click();
  await expect(status).toHaveText("新しいバージョンがあります");
  await check.click();
  await expect(status).toHaveText("最新版です");
});
