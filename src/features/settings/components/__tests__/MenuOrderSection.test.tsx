import { render, screen, fireEvent } from "@testing-library/react";
import { MenuOrderSection } from "../MenuOrderSection";
import { getTodoLists } from "@/features/todo-lists/storage";
import { VISIBLE_FEATURE_ITEMS } from "../../state/constants";
import type { VisibleFeaturesState } from "../../state/featureVisibility";
import texts from "../../locales/ja.json";

jest.mock("@/features/todo-lists/storage", () => ({
  getTodoLists: jest.fn(() => [
    { id: "list-1", title: "買い物リスト", items: [] },
  ]),
}));

const allOn = Object.fromEntries(
  VISIBLE_FEATURE_ITEMS.map((item) => [item.key, true]),
) as VisibleFeaturesState;

describe("MenuOrderSection", () => {
  const defaultProps = {
    visibleFeatures: allOn,
    menuOrder: ["todo-list:list-1", "journal", "calendar"],
    setMenuOrderAction: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("タイトル、説明、リセットボタン、メニュー項目一覧をレンダリングする", () => {
    render(<MenuOrderSection {...defaultProps} />);

    expect(screen.getByText(texts.menuOrder.title)).toBeInTheDocument();
    expect(screen.getByText(texts.menuOrder.description)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: texts.menuOrder.resetButton }),
    ).toBeInTheDocument();

    expect(screen.getByText("買い物リスト")).toBeInTheDocument();
    expect(screen.getByText("ジャーナル")).toBeInTheDocument();
  });

  it("並び替えの一覧に「業務日誌」が出る", () => {
    render(<MenuOrderSection {...defaultProps} />);

    expect(screen.getByText("業務日誌")).toBeInTheDocument();
  });

  it("リセットボタンをクリックすると初期順序でsetMenuOrderActionが呼ばれる", () => {
    render(<MenuOrderSection {...defaultProps} />);

    fireEvent.click(
      screen.getByRole("button", { name: texts.menuOrder.resetButton }),
    );

    expect(defaultProps.setMenuOrderAction).toHaveBeenCalled();
  });

  it("項目のドラッグアンドドロップで並び替えが発生する", () => {
    const { container } = render(<MenuOrderSection {...defaultProps} />);

    const listItems = container.querySelectorAll("li");
    expect(listItems.length).toBeGreaterThan(1);

    // 最初の項目をドラッグ開始
    fireEvent.dragStart(listItems[0]);

    // 2番目の項目の上にドラッグ
    fireEvent.dragOver(listItems[1]);

    // 2番目の項目にドロップ
    fireEvent.drop(listItems[1]);

    expect(defaultProps.setMenuOrderAction).toHaveBeenCalled();

    // dragEnd で状態がリセットされる
    fireEvent.dragEnd(listItems[0]);
  });

  it("表示設定で OFF の機能は一覧に出さない", () => {
    render(
      <MenuOrderSection
        {...defaultProps}
        visibleFeatures={{ ...allOn, journal: false }}
      />,
    );

    expect(screen.queryByText("ジャーナル")).not.toBeInTheDocument();
    expect(screen.getByText("業務日誌")).toBeInTheDocument();
  });

  it("Todoリスト機能が OFF ならすべての Todoリストを出さない", () => {
    render(
      <MenuOrderSection
        {...defaultProps}
        visibleFeatures={{ ...allOn, todoLists: false }}
      />,
    );

    expect(screen.queryByText("買い物リスト")).not.toBeInTheDocument();
  });

  it("非表示の Todoリストは出さない", () => {
    jest.mocked(getTodoLists).mockReturnValueOnce([
      {
        id: "list-1",
        title: "買い物リスト",
        items: [],
        isHidden: true,
        createdAt: "",
        updatedAt: "",
      },
    ]);
    render(<MenuOrderSection {...defaultProps} />);

    expect(screen.queryByText("買い物リスト")).not.toBeInTheDocument();
  });

  it("並び替えても非表示の項目は位置を保つ", () => {
    const setMenuOrderAction = jest.fn();
    const { container } = render(
      <MenuOrderSection
        menuOrder={["journal", "weekly-log", "calendar"]}
        setMenuOrderAction={setMenuOrderAction}
        visibleFeatures={{ ...allOn, weeklyLog: false }}
      />,
    );
    const rows = container.querySelectorAll("li");

    fireEvent.dragStart(rows[0]);
    fireEvent.drop(rows[1]);

    expect(setMenuOrderAction.mock.calls[0][0].slice(0, 3)).toEqual([
      "calendar",
      "weekly-log",
      "journal",
    ]);
  });

  it("リセットは非表示の項目も含めて書く", () => {
    render(
      <MenuOrderSection
        {...defaultProps}
        visibleFeatures={{ ...allOn, journal: false }}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: texts.menuOrder.resetButton }),
    );

    expect(defaultProps.setMenuOrderAction.mock.calls[0][0]).toContain(
      "journal",
    );
  });

  it("表示設定が変わると、再読込なしで一覧に反映する", () => {
    const { rerender } = render(<MenuOrderSection {...defaultProps} />);
    expect(screen.getByText("ジャーナル")).toBeInTheDocument();

    rerender(
      <MenuOrderSection
        {...defaultProps}
        visibleFeatures={{ ...allOn, journal: false }}
      />,
    );

    expect(screen.queryByText("ジャーナル")).not.toBeInTheDocument();
  });
});
