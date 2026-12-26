import {
  getStoredFilterCategory,
  getStoredIsEditMode,
  saveFilterCategory,
  saveIsEditMode,
  saveViewMode,
} from "../homeViewPersistence";

describe("homeViewPersistence の分岐", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getStoredFilterCategory", () => {
    // 未保存・不正値も all になるため、保存値 all の読み取りは結果だけでは区別できない。
    // 保存された "all" を読んでも all のままであることだけを確かめる
    it("保存値 all は all のまま", () => {
      localStorage.setItem("filterCategory", "all");

      expect(getStoredFilterCategory()).toBe("all");
    });

    it("有効なカテゴリが保存されていればそれを返す", () => {
      localStorage.setItem("filterCategory", "health");

      expect(getStoredFilterCategory()).toBe("health");
    });

    it("未保存・空文字は all", () => {
      expect(getStoredFilterCategory()).toBe("all");

      localStorage.setItem("filterCategory", "");
      expect(getStoredFilterCategory()).toBe("all");
    });
  });

  describe("getStoredIsEditMode", () => {
    it("true・壊れた値は編集モード（false だけが非編集）", () => {
      localStorage.setItem("isEditMode", "true");
      expect(getStoredIsEditMode()).toBe(true);

      localStorage.setItem("isEditMode", "garbage");
      expect(getStoredIsEditMode()).toBe(true);
    });
  });

  describe("保存", () => {
    it("viewMode は数値を文字列で保存する", () => {
      saveViewMode(3);

      expect(localStorage.getItem("viewMode")).toBe("3");
    });

    it("isEditMode は true を文字列で保存する", () => {
      saveIsEditMode(true);

      expect(localStorage.getItem("isEditMode")).toBe("true");
    });

    it("保存した値を読み戻せる", () => {
      saveFilterCategory("health");

      expect(getStoredFilterCategory()).toBe("health");
    });
  });

  describe("localStorage の例外", () => {
    // 現状: 読み書きとも try/catch が無く、localStorage が例外を投げると呼び出し元へ伝わる
    // （既定値には戻らない）。既定値へ戻す意図なら本体の修正が必要（報告の要確認）
    it("読み取りの例外はそのまま投げる", () => {
      jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
        throw new Error("denied");
      });

      expect(() => getStoredFilterCategory()).toThrow("denied");
      expect(() => getStoredIsEditMode()).toThrow("denied");
    });

    it("書き込みの例外はそのまま投げる", () => {
      jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("quota");
      });

      expect(() => saveFilterCategory("all")).toThrow("quota");
      expect(() => saveViewMode(1)).toThrow("quota");
      expect(() => saveIsEditMode(false)).toThrow("quota");
    });
  });
});
