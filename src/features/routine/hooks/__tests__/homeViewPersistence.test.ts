import {
  getStoredFilterCategory,
  getStoredIsEditMode,
  saveFilterCategory,
  saveIsEditMode,
  saveViewMode,
} from "../homeViewPersistence";

describe("homeViewPersistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("不正なfilterCategoryはallへフォールバックする", () => {
    localStorage.setItem("filterCategory", "invalid");

    expect(getStoredFilterCategory()).toBe("all");
  });

  it("保存ヘルパーは対応するキーへ書き込む", () => {
    saveFilterCategory("health");
    saveViewMode("holiday");
    saveIsEditMode(false);

    expect(localStorage.getItem("filterCategory")).toBe("health");
    expect(localStorage.getItem("viewMode")).toBe("holiday");
    expect(localStorage.getItem("isEditMode")).toBe("false");
  });

  it("isEditMode未保存時はtrue、false保存時のみfalseを返す", () => {
    expect(getStoredIsEditMode()).toBe(true);

    localStorage.setItem("isEditMode", "false");
    expect(getStoredIsEditMode()).toBe(false);
  });
});
