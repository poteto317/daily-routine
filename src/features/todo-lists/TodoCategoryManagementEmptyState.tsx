"use client";

import texts from "./locales/ja.json";

import { CategoryEmptyState } from "@/components/CategoryEmptyState";

export const TodoCategoryManagementEmptyState = () => (
  <CategoryEmptyState
    emptyMessage={texts.categoryManagement.emptyMessage}
    emptyDescription={texts.categoryManagement.emptyDescription}
  />
);
