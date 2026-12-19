import { expect, test } from "@playwright/test";
import { loginAnonymously, navigateViaMenu } from "./helpers";

test("ホームではフォントを先読みせず、タイマーで等幅フォントを読み込む", async ({
  page,
}) => {
  const fonts: string[] = [];
  page.on("request", (request) => {
    if (
      request.resourceType() === "font" &&
      new URL(request.url()).pathname.startsWith("/_next/static/media/")
    ) {
      fonts.push(request.url());
    }
  });

  await loginAnonymously(page);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  expect(fonts).toHaveLength(0);

  await navigateViaMenu(page, "ポモドーロ");
  const timer = page.getByText(/^\d{2}:\d{2}$/).first();
  await expect(timer).toBeVisible();
  await expect(timer).toHaveCSS("font-family", /Geist.*Mono/i);
  await expect
    .poll(() =>
      timer.evaluate((element) => {
        const family = getComputedStyle(element)
          .fontFamily.split(",")[0]
          .replace(/["']/g, "")
          .trim();
        return Array.from(document.fonts).some(
          (font) =>
            font.family.replace(/["']/g, "") === family &&
            font.status === "loaded",
        );
      }),
    )
    .toBe(true);
});
