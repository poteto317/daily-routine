import type { ReactNode } from "react";
import type { DragEndEvent } from "@dnd-kit/core";
import { getTodoLists } from "@/features/todo-lists/storage";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FeatureVisibilitySection } from "../FeatureVisibilitySection";
import { VISIBLE_FEATURE_ITEMS } from "../../state/constants";
import type { VisibleFeaturesState } from "../../state/featureVisibility";

/** 項目の一覧から作るので、機能を足しても手で直さなくてよい */
const allOn = Object.fromEntries(
  VISIBLE_FEATURE_ITEMS.map((item) => [item.key, true]),
) as VisibleFeaturesState;

let mockDragEnd: (event: DragEndEvent) => void;

jest.mock("@dnd-kit/core", () => ({
  ...jest.requireActual("@dnd-kit/core"),
  DndContext: ({
    children,
    onDragEnd,
  }: {
    children: ReactNode;
    onDragEnd: (event: DragEndEvent) => void;
  }) => {
    mockDragEnd = onDragEnd;
    return children;
  },
}));

jest.mock("@/features/todo-lists/storage", () => ({
  getTodoLists: jest.fn(() => [{ id: "a", title: "買い物", items: [] }]),
}));

const orderProps = { menuOrder: [], setMenuOrderAction: jest.fn() };

const dragEnd = (active: string, over: string | null) =>
  act(() => {
    mockDragEnd({
      active: { id: active },
      over: over === null ? null : { id: over },
    } as unknown as DragEndEvent);
  });

describe("FeatureVisibilitySection", () => {
  const defaultTodoLists = jest.mocked(getTodoLists).getMockImplementation();

  afterEach(() => {
    jest.mocked(getTodoLists).mockImplementation(defaultTodoLists!);
  });

  it("menuOrder の順に並べる", () => {
    render(
      <FeatureVisibilitySection
        {...orderProps}
        menuOrder={["budget", "journal"]}
        visibleFeatures={allOn}
        setVisibleFeatures={jest.fn()}
      />,
    );

    const names = screen
      .getAllByRole("switch")
      .map((toggle) => toggle.getAttribute("aria-label"));
    expect(names.slice(0, 2)).toEqual(["家計簿", "ジャーナル"]);
  });

  it("Todoが追加された後の移動では最新のリストIDを使う", () => {
    const setMenuOrderAction = jest.fn();
    const section = (menuOrder: string[]) => (
      <FeatureVisibilitySection
        menuOrder={menuOrder}
        setMenuOrderAction={setMenuOrderAction}
        visibleFeatures={allOn}
        setVisibleFeatures={jest.fn()}
      />
    );
    jest.mocked(getTodoLists).mockReturnValueOnce([]);
    const { rerender } = render(section([]));
    rerender(section(["journal", "todo-list-a", "budget"]));
    dragEnd("todoLists", "journal");
    const [order] = setMenuOrderAction.mock.calls[0];
    expect(order.slice(0, 3)).toEqual(["todo-list-a", "journal", "budget"]);
    expect(order).not.toContain("todo-lists");
  });

  it("固定の項目にはドラッグハンドルを出さない", () => {
    render(
      <FeatureVisibilitySection
        {...orderProps}
        visibleFeatures={allOn}
        setVisibleFeatures={jest.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "ジャーナルを並び替え" }),
    ).toBeInTheDocument();
    for (const label of [
      "同期履歴管理",
      "テストマトリクス",
      "アカウント管理",
    ]) {
      expect(
        screen.queryByRole("button", { name: `${label}を並び替え` }),
      ).not.toBeInTheDocument();
    }
  });

  it("ドラッグで並び替えた順を保存する", () => {
    const setMenuOrderAction = jest.fn();
    render(
      <FeatureVisibilitySection
        menuOrder={[]}
        setMenuOrderAction={setMenuOrderAction}
        visibleFeatures={allOn}
        setVisibleFeatures={jest.fn()}
      />,
    );

    dragEnd("weeklyLog", "journal");

    const [order] = setMenuOrderAction.mock.calls[0];
    expect(order.slice(0, 2)).toEqual(["weekly-log", "journal"]);
    expect(order).toContain("todo-list-a");
  });

  it("「Todoリスト」の行を動かすと全リストがまとまって移動する", () => {
    jest.mocked(getTodoLists).mockReturnValue([
      { id: "a", title: "買い物", items: [], createdAt: "", updatedAt: "" },
      { id: "b", title: "仕事", items: [], createdAt: "", updatedAt: "" },
    ]);
    const setMenuOrderAction = jest.fn();
    render(
      <FeatureVisibilitySection
        menuOrder={["todo-list-a", "journal", "todo-list-b"]}
        setMenuOrderAction={setMenuOrderAction}
        visibleFeatures={allOn}
        setVisibleFeatures={jest.fn()}
      />,
    );

    dragEnd("todoLists", "journal");

    const [order] = setMenuOrderAction.mock.calls[0];
    expect(order.slice(0, 3)).toEqual([
      "journal",
      "todo-list-a",
      "todo-list-b",
    ]);
  });

  it("Todoリストが 0 件でも行を動かすと todo-lists を保存する", () => {
    jest.mocked(getTodoLists).mockReturnValue([]);
    const setMenuOrderAction = jest.fn();
    render(
      <FeatureVisibilitySection
        menuOrder={[]}
        setMenuOrderAction={setMenuOrderAction}
        visibleFeatures={allOn}
        setVisibleFeatures={jest.fn()}
      />,
    );

    dragEnd("todoLists", "journal");

    const [order] = setMenuOrderAction.mock.calls[0];
    expect(order.slice(0, 2)).toEqual(["todo-lists", "journal"]);
  });

  it.each([
    ["journal", null],
    ["unknown", "journal"],
    ["journal", "unknown"],
    ["syncManagement", "journal"],
    ["journal", "journal"],
    ["journal", "syncManagement"],
  ])("%s → %s は保存しない", (active, over) => {
    const setMenuOrderAction = jest.fn();
    render(
      <FeatureVisibilitySection
        menuOrder={[]}
        setMenuOrderAction={setMenuOrderAction}
        visibleFeatures={allOn}
        setVisibleFeatures={jest.fn()}
      />,
    );

    dragEnd(active, over);

    expect(setMenuOrderAction).not.toHaveBeenCalled();
  });

  it("「業務日誌」のトグルを操作すると weeklyLog だけが変わる（キーの取り違えの検出）", () => {
    const setVisibleFeatures = jest.fn();
    render(
      <FeatureVisibilitySection
        {...orderProps}
        visibleFeatures={allOn}
        setVisibleFeatures={setVisibleFeatures}
      />,
    );

    fireEvent.click(screen.getByRole("switch", { name: /業務日誌/ }));

    expect(setVisibleFeatures).toHaveBeenCalledTimes(1);
    expect(setVisibleFeatures).toHaveBeenCalledWith({
      ...allOn,
      weeklyLog: false,
    });
  });

  it("「業務日誌」のトグルはジャーナルの直後に並ぶ（メニューと同じ位置）", () => {
    render(
      <FeatureVisibilitySection
        {...orderProps}
        visibleFeatures={allOn}
        setVisibleFeatures={jest.fn()}
      />,
    );

    const names = screen
      .getAllByRole("switch")
      .map(
        (toggle) =>
          toggle.getAttribute("aria-label") ?? toggle.textContent ?? "",
      );
    const journalIndex = names.findIndex((name) => /ジャーナル/.test(name));

    expect(journalIndex).toBeGreaterThanOrEqual(0);
    expect(names[journalIndex + 1]).toMatch(/業務日誌/);
  });
});
