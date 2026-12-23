import { createElement, type ReactElement } from "react";
import { FeaturePage } from "./FeaturePage";
import type { PageType } from "./types";

export const resolvePageContent = (
  page: PageType,
): ReactElement | undefined => {
  if (page === "home") return undefined;

  return createElement(FeaturePage, { key: page, page });
};
