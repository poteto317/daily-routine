import { checkMatrixReset, checkMatrixUpdates } from "./matrixCases";

import {
  createCollapseAllState,
  createResetTestMatrixState,
  findSelectedTestMatrixItem,
  toggleCollapsedCategoryId,
  updateDetailCaseNote,
  updateDetailCaseStatus,
  updateTestMatrixItemNote,
  updateTestMatrixItemStatus,
} from "../testMatrixPageStateActions";

jest.mock("../initialData", () => ({
  buildInitialData: jest.fn(() => [
    {
      id: "auth",
      title: "認証",
      items: [
        {
          id: "1-1",
          label: "ログイン",
          pc: "unchecked",
          sp: "unchecked",
          note: "",
        },
      ],
    },
  ]),
}));

describe("testMatrixPageStateActions", () => {
  const categories = [
    {
      id: "auth",
      title: "認証",
      items: [
        {
          id: "1-1",
          label: "ログイン",
          pc: "unchecked" as const,
          sp: "unchecked" as const,
          note: "",
        },
      ],
    },
  ];

  checkMatrixUpdates({
    updateDetailCaseNote,
    updateDetailCaseStatus,
    updateTestMatrixItemNote,
    updateTestMatrixItemStatus,
  });

  it("選択アイテム検索と折りたたみ state を返す", () => {
    expect(findSelectedTestMatrixItem(categories, "1-1")).toEqual(
      categories[0].items[0],
    );
    expect(findSelectedTestMatrixItem(categories, null)).toBeNull();

    const collapsed = toggleCollapsedCategoryId(new Set<string>(), "auth");
    expect(collapsed.has("auth")).toBe(true);
    expect(toggleCollapsedCategoryId(collapsed, "auth").size).toBe(0);

    expect(createCollapseAllState(false, categories)).toEqual({
      collapseAll: true,
      collapsedIds: new Set(["auth"]),
    });
    expect(createCollapseAllState(true, categories)).toEqual({
      collapseAll: false,
      collapsedIds: new Set(),
    });
  });

  checkMatrixReset({ createResetTestMatrixState });
});
