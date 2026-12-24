import { test as base } from "@playwright/test";
import { clearStorageOnFirstNavigation } from "./helpers";

export { expect, type Page } from "@playwright/test";

export const test = base.extend({
  page: async ({ page }, runTest) => {
    await clearStorageOnFirstNavigation(page);
    await runTest(page);
  },
});
