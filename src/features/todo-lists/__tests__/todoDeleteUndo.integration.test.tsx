import { act, fireEvent, render, screen } from "@testing-library/react";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { setSelectedTodoListId } from "../selectedTodoList";
import {
  getTodoCategories,
  getTodoLists,
  saveTodoCategories,
  saveTodoLists,
} from "../storage";
import { TodoCategoryManagementPage } from "../TodoCategoryManagementPage";
import { TodoListManagementPage } from "../TodoListManagementPage";
import { TodoListsPage } from "../TodoListsPage";
import { createList, createTaskList } from "./todoFixtures";

jest.mock("@/features/routine/pages/NavigationContext", () => ({
  useNavigationContext: () => jest.fn(),
}));

const undoDelete = () => {
  act(() => {
    expect(getUndoOffer()?.undo()).toBe("restored");
  });
};

let confirmSpy: jest.SpyInstance;

beforeEach(() => {
  localStorage.clear();
  clearUndoOffer();
  confirmSpy = jest.spyOn(window, "confirm");
});

afterEach(() => {
  expect(confirmSpy).not.toHaveBeenCalled();
  confirmSpy.mockRestore();
});

describe("アイテム", () => {
  const lists = [createTaskList(), createList({ id: "list-2", title: "仕事" })];
  const savedTitles = () => getTodoLists()[0].items.map(({ title }) => title);
  const deleteFirstItem = () => {
    fireEvent.click(screen.getAllByLabelText("アクションメニュー")[0]);
    fireEvent.click(screen.getByRole("button", { name: /削除/ }));
  };

  beforeEach(() => {
    saveTodoLists(lists);
    setSelectedTodoListId("list-1");
    render(<TodoListsPage />);
  });

  it("確認せずに消え、元に戻すと一覧と保存データに戻る", () => {
    deleteFirstItem();

    expect(screen.queryByText("Task 1")).not.toBeInTheDocument();
    expect(savedTitles()).toEqual(["Task 2"]);
    expect(getUndoOffer()?.message).toBe("「Task 1」を削除しました");

    undoDelete();

    expect(screen.getByText("Task 1")).toBeInTheDocument();
    expect(getTodoLists()).toEqual(lists);
  });

  it("消した後に別のアイテムを足してから元に戻すと、両方が残る", () => {
    deleteFirstItem();
    fireEvent.change(screen.getByPlaceholderText("Todoを追加..."), {
      target: { value: "New Task" },
    });
    fireEvent.click(screen.getByText("追加"));

    undoDelete();

    expect(screen.getByText("Task 1")).toBeInTheDocument();
    expect(screen.getByText("New Task")).toBeInTheDocument();
    expect(savedTitles()).toEqual(["Task 1", "Task 2", "New Task"]);
  });

  it("別のリストへ切り替えると、元に戻せなくなる", () => {
    deleteFirstItem();
    expect(getUndoOffer()).not.toBeNull();

    act(() => setSelectedTodoListId("list-2"));

    expect(screen.getByText("仕事")).toBeInTheDocument();
    expect(getUndoOffer()).toBeNull();
  });
});

it("リストは確認せずに消え、元に戻すと一覧と保存データに戻る", () => {
  const lists = [createTaskList(), createList({ id: "list-2", title: "仕事" })];
  saveTodoLists(lists);
  render(<TodoListManagementPage />);

  fireEvent.click(screen.getByLabelText("Inbox を削除"));

  expect(screen.queryByText("✅ Inbox")).not.toBeInTheDocument();
  expect(getTodoLists()).toEqual([lists[1]]);
  expect(getUndoOffer()?.message).toBe("「Inbox」を削除しました");

  undoDelete();

  expect(screen.getByText("✅ Inbox")).toBeInTheDocument();
  expect(getTodoLists()).toEqual(lists);
});

it("カテゴリは確認せずに消え、元に戻すと一覧と保存データに戻る", () => {
  const categories = [
    { id: "cat-1", name: "仕事", createdAt: "2026-03-07T00:00:00.000Z" },
  ];
  saveTodoCategories(categories);
  render(<TodoCategoryManagementPage />);

  fireEvent.click(screen.getByLabelText("仕事 を削除"));

  expect(screen.getByText("カテゴリはまだありません")).toBeInTheDocument();
  expect(getTodoCategories()).toEqual([]);
  expect(getUndoOffer()?.message).toBe("「仕事」を削除しました");

  undoDelete();

  expect(screen.getByText("🏷️ 仕事")).toBeInTheDocument();
  expect(getTodoCategories()).toEqual(categories);
});
