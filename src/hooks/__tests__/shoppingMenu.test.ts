import { filterStaticHeaderMenuItems } from "@/hooks/staticHeaderMenuItems";
import { VALID_PAGES, type PageType } from "@/types/pageType";

it("以前の設定では買い物リストを表示し、明示して非表示にできる", () => {
  const menu = (shoppingList?: boolean) =>
    filterStaticHeaderMenuItems({
      visibleFeatures: { shoppingList },
      isAdmin: false,
      isPageType: (route): route is PageType =>
        VALID_PAGES.some((page) => page === route),
    });
  expect(menu()).toContainEqual(
    expect.objectContaining({
      id: "shopping-list",
      route: "shopping-list",
      label: "買い物リスト",
    }),
  );
  expect(menu(false).some((i) => i.id === "shopping-list")).toBe(false);
});
