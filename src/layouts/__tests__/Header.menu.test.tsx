import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  clearLoadedPagesForTest,
  PAGE_LOADERS,
  type FeaturePageType,
} from "@/features/routine/pages/pageLoaders";
import {
  cleanupHeaderTestDefaults,
  mockOnNavigateAction,
  renderHeader,
  setupHeaderTestDefaults,
} from "./Header.test-setup";

describe("Header menu", () => {
  let restoreLoaders: (() => void)[] = [];

  beforeEach(() => {
    setupHeaderTestDefaults();
  });

  afterEach(() => {
    cleanupHeaderTestDefaults();
    restoreLoaders.forEach((restore) => restore());
    restoreLoaders = [];
    clearLoadedPagesForTest();
  });

  it("メニューボタンはaria属性を持つ", () => {
    renderHeader();
    const menuButton = screen.getByLabelText("メニュー");
    expect(menuButton).toHaveAttribute("aria-expanded", "false");
    expect(menuButton).toHaveAttribute("aria-controls", "header-menu-panel");
  });

  it("メニュー開閉でaria-expandedが更新される", () => {
    renderHeader();
    const menuButton = screen.getByLabelText("メニュー");

    fireEvent.click(menuButton);
    expect(menuButton).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(menuButton);
    expect(menuButton).toHaveAttribute("aria-expanded", "false");
  });

  it("メニュー展開時に先頭項目へフォーカスする", async () => {
    renderHeader();
    fireEvent.click(screen.getByLabelText("メニュー"));

    await waitFor(() => {
      expect(screen.getByText("ルーティン").closest("button")).toHaveFocus();
    });
  });

  it("Escapeキーでメニューが閉じる", () => {
    renderHeader();
    const menuButton = screen.getByLabelText("メニュー");

    fireEvent.click(menuButton);
    fireEvent.keyDown(menuButton, { key: "Escape" });

    expect(menuButton).toHaveAttribute("aria-expanded", "false");
    expect(menuButton).toHaveFocus();
  });

  it("メニューから設定に遷移できる", () => {
    renderHeader();
    fireEvent.click(screen.getByLabelText("メニュー"));
    fireEvent.click(screen.getByText("設定"));

    expect(mockOnNavigateAction).toHaveBeenCalledWith("settings");
  });

  it("メニューを開いただけでは画面のコードを先読みせず、項目に触れるとその画面だけを先読みする", async () => {
    const loaded: FeaturePageType[] = [];
    (Object.keys(PAGE_LOADERS) as FeaturePageType[]).forEach((page) => {
      const load = jest.spyOn(PAGE_LOADERS, page).mockImplementation(() => {
        loaded.push(page);
        return Promise.resolve(() => null);
      });
      restoreLoaders.push(() => load.mockRestore());
    });
    renderHeader();
    fireEvent.click(screen.getByLabelText("メニュー"));
    await waitFor(() => {
      expect(screen.getByText("ルーティン").closest("button")).toHaveFocus();
    });
    expect(loaded).toEqual([]);

    await userEvent.hover(screen.getByText("設定"));
    expect(loaded).toEqual(["settings"]);
    expect(mockOnNavigateAction).not.toHaveBeenCalled();
  });

  it("メニューからTodoリスト管理に遷移できる", () => {
    renderHeader();
    fireEvent.click(screen.getByLabelText("メニュー"));
    fireEvent.click(screen.getByText("Todoリスト管理"));

    expect(mockOnNavigateAction).toHaveBeenCalledWith("todo-list-management");
  });
});
