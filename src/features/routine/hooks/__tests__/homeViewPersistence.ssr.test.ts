/**
 * @jest-environment node
 */
import {
  getStoredFilterCategory,
  getStoredIsEditMode,
  saveFilterCategory,
  saveIsEditMode,
  saveViewMode,
} from "../homeViewPersistence";

describe("homeViewPersistence（window が無い環境）", () => {
  it("window が無ければ localStorage に触れず既定値を返す", () => {
    expect(typeof window).toBe("undefined");

    expect(getStoredFilterCategory()).toBe("all");
    expect(getStoredIsEditMode()).toBe(true);
  });

  it("window が無ければ保存は何もせず例外も出さない", () => {
    expect(() => {
      saveFilterCategory("health");
      saveViewMode(2);
      saveIsEditMode(false);
    }).not.toThrow();
  });
});
