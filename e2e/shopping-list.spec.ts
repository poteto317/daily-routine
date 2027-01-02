import { expect, test, type Page } from "./fixtures";
import { loginAnonymously, navigateViaMenu } from "./helpers";
import { submitTodoList } from "./todoListForm";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const budget = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.includes("budget-"))
      .sort()
      .map((key) => [key, localStorage.getItem(key)]),
  );

test.describe("買い物リスト", () => {
  test("買い時はリストの中でだけ提案し、見送り後の購入と訂正を家計簿に一度だけ反映する", async ({
    page,
  }) => {
    await loginAnonymously(page);
    await page.clock.setFixedTime(new Date("2026-12-10T12:00:00+09:00"));
    const before = await budget(page);
    await navigateViaMenu(page, "買い物リスト");
    await button(page, "繰り返し").click();
    await button(page, "追加").click();
    await field(page, "品名").fill("洗濯洗剤");
    await field(page, "購入間隔（日）").fill("14");
    await field(page, "次回購入日").fill("2026-12-10");
    await button(page, "追加する").click();
    await navigateViaMenu(page, "ルーティン");
    await expect(button(page, "ルーティンを追加")).toBeVisible();
    const reminder = page.getByText(/そろそろ買い時/);
    await expect(reminder).toHaveCount(0);
    await navigateViaMenu(page, "買い物リスト");
    await expect(reminder).toBeVisible();
    await button(page, "まだ必要ない").click();
    await expect(
      page.getByRole("status").filter({ hasText: "17日ごと" }),
    ).toContainText("2026年12月13日");
    await expect(reminder).toBeHidden();
    expect(await budget(page)).toEqual(before);
    await button(page, "繰り返し").click();
    await button(page, "買った").click();
    await field(page, "購入金額（円）").fill("498");
    await button(page, "購入を記録").click();
    await page.reload();
    await button(page, "購入履歴").click();
    await page.getByRole("button", { name: /洗濯洗剤の詳細.*498円/ }).click();
    await button(page, "金額・店を訂正").click();
    await field(page, "購入金額（円）").fill("398");
    await field(page, "購入店").fill("中央薬局");
    await button(page, "変更を保存").click();
    await expect(page.getByText("中央薬局")).toBeVisible();
    await expect(page.getByText("398円").first()).toBeVisible();
    await navigateViaMenu(page, "家計簿");
    await expect(
      page.getByRole("button", { name: /の支出を編集/ }),
    ).toHaveCount(1);
    await expect(
      page.getByText("買い物リスト", { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText(/[￥¥]398/).first()).toBeVisible();
    await navigateViaMenu(page, "買い物リスト");
    await button(page, "購入履歴").click();
    await page.getByRole("button", { name: /洗濯洗剤の詳細.*398円/ }).click();
    await button(page, "最新の購入を取り消す").click();
    await button(page, "取り消す").click();
    await navigateViaMenu(page, "家計簿");
    await expect(page.getByRole("heading", { name: /支出一覧/ })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /の支出を編集/ }),
    ).toHaveCount(0);
  });

  test("スマホ幅で先に登録したレシートとまとめて、カテゴリと件数を家計簿に表示する", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await loginAnonymously(page);
    await page.clock.setFixedTime(new Date("2026-12-10T12:00:00+09:00"));
    await page.evaluate(() => {
      // ローカル匿名ログインでは撮影できないので、読み取り確認後の1件を用意する。
      const prefix = "user:local-anonymous:budget-";
      const date = "2026-12-10";
      const createdAt = date + "T01:00:00Z";
      const receipt = {
        id: "r",
        origin: "receipt",
        amount: 498,
        categoryId: "food",
        date,
        createdAt,
        purchaseLinks: [],
      };
      localStorage.setItem(
        prefix + "data",
        JSON.stringify({ expenses: { "2026-12": [receipt] } }),
      );
      localStorage.setItem(
        prefix + "categories",
        JSON.stringify([{ id: "food", name: "食費", createdAt }]),
      );
    });
    await navigateViaMenu(page, "買い物リスト");
    await button(page, "追加").click();
    await field(page, "品名").fill("コーヒー豆");
    await button(page, "追加する").click();
    await button(page, "買った").click();
    await field(page, "購入金額（円）").fill("498");
    await expect(page.getByRole("radio", { name: /レシート/ })).toBeChecked();
    await button(page, "購入を記録").click();
    await navigateViaMenu(page, "家計簿");
    await expect(
      page.getByRole("button", { name: /の支出を編集/ }),
    ).toHaveCount(1);
    await expect(page.getByText("レシート · 買い物1件")).toBeVisible();
    const label = page.getByText(/🏷.*食費/);
    await expect(label).toBeVisible();
    expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  });
  test("画面を開いたまま日本時間で日付をまたぐと買い時と未指定の購入日が更新される", async ({
    page,
  }) => {
    await loginAnonymously(page);
    await page.clock.setFixedTime(new Date("2026-12-30T14:59:30Z"));
    await navigateViaMenu(page, "買い物リスト");
    await button(page, "繰り返し").click();
    await button(page, "追加").click();
    await field(page, "品名").fill("コーヒー豆");
    await field(page, "購入間隔（日）").fill("7");
    await field(page, "次回購入日").fill("2027-01-01");
    await button(page, "追加する").click();
    await button(page, "買うもの").click();
    await expect(page.getByText("今買うものはありません")).toBeVisible();
    const resume = async (when: string) => {
      await page.clock.setFixedTime(new Date(when));
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    };
    await resume("2026-12-30T15:00:00Z");
    await expect(page.getByText(/そろそろ買い時/)).toBeVisible();
    await button(page, "買った").click();
    const day = field(page, "購入日");
    await expect(day).toHaveValue("2026-12-31");
    await resume("2026-12-31T15:00:00Z");
    await expect(day).toHaveValue("2027-01-01");
    await day.fill("2026-12-31");
    await resume("2027-01-01T15:00:00Z");
    await expect(day).toHaveValue("2026-12-31");
  });

  test("スマホ幅で候補の比較から購入まで進める", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await loginAnonymously(page);
    await navigateViaMenu(page, "買い物リスト");
    await button(page, "いつか買う").click();
    await button(page, "追加").click();
    await field(page, "品名").fill("コーヒーミル");
    await field(page, "品名").press("Enter");
    await expect(
      page.getByRole("heading", { name: "コーヒーミル" }),
    ).toBeFocused();
    for (const [product, store, amount] of [
      ["手挽きミル", "道具店", "3200"],
      ["電動ミル", "電器店", "6500"],
    ]) {
      await button(page, "候補を追加").click();
      await field(page, "製品名").fill(product);
      await field(page, "予定価格（円）").fill(amount);
      await field(page, "購入先").fill(store);
      await field(page, "商品URL").fill("https://example.com/product");
      await button(page, "候補を保存").click();
    }
    const manual = page.getByRole("article", { name: "手挽きミル" });
    await expect(manual.getByText("3,200円")).toBeVisible();
    await expect(page.getByText("6,500円")).toBeVisible();
    expect(
      await page
        .locator("main")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await manual.getByRole("button", { name: "この製品を買った" }).click();
    await expect(field(page, "購入店")).toHaveValue("道具店");
    await expect(field(page, "購入金額（円）")).toHaveValue("");
    await button(page, "購入を記録").click();
    await page.reload();
    await button(page, "購入履歴").click();
    await expect(page.getByText(/手挽きミル.*道具店/)).toBeVisible();
    await expect(page.getByText("金額未入力")).toBeVisible();
  });

  test("長い型番の製品でも購入履歴から横にスクロールせず訂正できる", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await loginAnonymously(page);
    await navigateViaMenu(page, "買い物リスト");
    await button(page, "追加").click();
    await field(page, "品名").fill("交換フィルター");
    await button(page, "追加する").click();
    await button(page, "買った").click();
    const model = "ABC12345".repeat(12);
    await field(page, "製品名").fill(model);
    await button(page, "購入を記録").click();
    await button(page, "購入履歴").click();
    await page.getByRole("button", { name: /交換フィルターの詳細/ }).click();
    await button(page, "金額・店を訂正").click();
    await expect(page.getByText(model, { exact: false })).toBeVisible();
    expect(
      await page
        .locator("main")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await field(page, "購入金額（円）").fill("998");
    await button(page, "変更を保存").click();
    await expect(page.getByText("998円").first()).toBeVisible();
  });

  test("既存のTodoがあっても空から始まり、買い物の登録や購入はTodoを変えない", async ({
    page,
  }) => {
    await loginAnonymously(page);
    await submitTodoList(page, "買い物リスト");
    const openList = async (type: "todo" | "shopping") => {
      await button(page, "メニュー").click();
      const name =
        type === "todo" ? /✅\s*買い物リスト$/ : /🛒\s*買い物リスト$/;
      await page.getByRole("menuitem", { name }).click();
    };
    await openList("todo");
    await page.getByPlaceholder("Todoを追加...").fill("トマト");
    await button(page, "追加").click();
    await expect(page.getByText("0/1 完了")).toBeVisible();
    const todos = () =>
      page.evaluate(() =>
        localStorage.getItem("user:local-anonymous:todo-lists"),
      );
    const before = await todos();
    expect(before).toContain("トマト");
    await openList("shopping");
    await expect(page.getByText("今買うものはありません")).toBeVisible();
    await expect(page.getByText(/トマト|Todo/)).toHaveCount(0);
    await button(page, "追加").click();
    await field(page, "品名").fill("トマト");
    await button(page, "追加する").click();
    await button(page, "買った").click();
    await button(page, "購入を記録").click();
    await expect(
      page.getByRole("status").filter({ hasText: "購入を記録しました" }),
    ).toBeVisible();
    expect(await todos()).toEqual(before);
    await openList("todo");
    await expect(page.getByText("0/1 完了")).toBeVisible();
  });

  test("非表示にしても保存した価格を残し、削除は元に戻すかJSONから復元できる", async ({
    page,
  }) => {
    await loginAnonymously(page);
    await navigateViaMenu(page, "買い物リスト");
    await button(page, "追加").click();
    await field(page, "品名").fill("チーズ");
    await button(page, "追加する").click();
    await button(page, "買った").click();
    await field(page, "購入金額（円）").fill("345");
    await button(page, "購入を記録").click();
    await navigateViaMenu(page, "設定");
    const toggle = page.getByRole("switch", {
      name: "買い物リスト",
      exact: true,
    });
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await button(page, "メニュー").click();
    await expect(
      page.getByRole("menuitem", { name: "ルーティン" }),
    ).toBeVisible();
    await expect(
      page.getByRole("menuitem", { name: "買い物リスト" }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await toggle.click();
    await expect(toggle).toBeChecked();
    const download = page.waitForEvent("download");
    await page
      .getByRole("button", { name: /エクスポート/ })
      .first()
      .click();
    const file = await (await download).path();
    await navigateViaMenu(page, "買い物リスト");
    await button(page, "購入履歴").click();
    const receipt = page.getByRole("button", { name: /チーズの詳細.*345円/ });
    await receipt.click();
    await button(page, "品目を削除").click();
    await expect(receipt).toHaveCount(0);
    await button(page, "元に戻す").click();
    await expect(receipt).toBeVisible();
    await receipt.click();
    await button(page, "品目を削除").click();
    await expect(receipt).toHaveCount(0);
    await navigateViaMenu(page, "設定");
    page.once("dialog", (dialog) => dialog.accept());
    await page.setInputFiles('input[type="file"]', file);
    const done = page.getByRole("button", { name: /インポート完了/ });
    await expect(done).toBeVisible();
    await expect(done).toBeHidden();
    await navigateViaMenu(page, "買い物リスト");
    await button(page, "購入履歴").click();
    await expect(receipt).toBeVisible();
  });

  test("早く買うと間隔が短くなり、手動で固定した後は見送りでも変わらない", async ({
    page,
  }) => {
    await loginAnonymously(page);
    await page.clock.setFixedTime(new Date("2026-12-20T12:00:00+09:00"));
    await navigateViaMenu(page, "買い物リスト");
    await button(page, "繰り返し").click();
    await button(page, "追加").click();
    await field(page, "品名").fill("お米");
    await field(page, "購入間隔（日）").fill("14");
    const due = field(page, "次回購入日");
    await expect(due).toHaveValue("2027-01-03");
    await button(page, "追加する").click();
    await button(page, "買った").click();
    await field(page, "購入日").fill("2026-12-10");
    await button(page, "購入を記録").click();
    await button(page, "買った").click();
    await expect(page.getByText(/14日ごと → 12日ごと/)).toBeVisible();
    await button(page, "購入を記録").click();
    const notice = page.getByRole("status").filter({ hasText: /日ごと/ });
    await expect(notice).toContainText("2027年1月1日");
    await button(page, "お米の詳細").click();
    await button(page, "品目を編集").click();
    await field(page, "購入間隔（日）").fill("21");
    await expect(due).toHaveValue("2027-01-10");
    await due.fill("2026-12-20");
    await field(page, "購入間隔を自動調整").uncheck();
    await button(page, "変更を保存").click();
    await button(page, "まだ必要ない").click();
    await expect(notice).toContainText("2026年12月25日 ・ 21日ごと");
    await page.reload();
    await expect(button(page, "まだ必要ない")).toHaveCount(0);
    await button(page, "繰り返し").click();
    await button(page, "お米の詳細").click();
    await expect(page.getByText(/間隔を固定/)).toBeVisible();
    await expect(page.getByText(/2026年12月25日 ・ 21日ごと/)).toBeVisible();
  });
});
