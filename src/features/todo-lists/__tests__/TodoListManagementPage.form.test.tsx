import { act, fireEvent, render, screen } from "@testing-library/react";
import { createList } from "./todoFixtures";
import { TodoListManagementPage } from "../TodoListManagementPage";

jest.mock("@/features/routine/pages/NavigationContext", () => ({
  useNavigationContext: jest.fn(() => jest.fn()),
}));

jest.mock("../storage", () => ({
  getTodoLists: jest.fn(),
}));

jest.mock("../sync", () => ({
  saveTodoListsToLocal: jest.fn(),
}));

import { getTodoLists } from "../storage";
import { saveTodoListsToLocal } from "../sync";

const mockSaveTodoListsToLocal = saveTodoListsToLocal as jest.MockedFunction<
  typeof saveTodoListsToLocal
>;

const OPEN_FORM_LABEL = "＋ 新しいリストを追加";
const TITLE_PLACEHOLDER = "リストのタイトル";

const getTitleInput = () => screen.getByPlaceholderText(TITLE_PLACEHOLDER);

const openForm = () => {
  fireEvent.click(screen.getByText(OPEN_FORM_LABEL));
  return getTitleInput();
};

const startEdit = (title: string) => {
  fireEvent.click(screen.getByRole("button", { name: `${title} を編集` }));
  return screen.getByDisplayValue(title);
};

describe("TodoListManagementPage の入力", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    (getTodoLists as jest.Mock).mockReturnValue([
      createList(),
      createList({ id: "list-2", title: "Home" }),
    ]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe("作成フォーム", () => {
    it("開いた 50ms 後に入力欄へフォーカスする", () => {
      render(<TodoListManagementPage />);
      const input = openForm();

      act(() => {
        jest.advanceTimersByTime(49);
      });
      expect(input).not.toHaveFocus();

      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(input).toHaveFocus();
    });

    it("Enter で作成するとフォームを閉じ、開き直すと入力が空になる", () => {
      render(<TodoListManagementPage />);
      const input = openForm();
      fireEvent.change(input, { target: { value: "買い物" } });
      fireEvent.keyDown(input, { key: "Enter" });

      expect(mockSaveTodoListsToLocal).toHaveBeenCalledTimes(1);
      expect(mockSaveTodoListsToLocal).toHaveBeenCalledWith([
        expect.objectContaining({ title: "Inbox" }),
        expect.objectContaining({ title: "Home" }),
        expect.objectContaining({ title: "買い物" }),
      ]);
      expect(screen.getByText("✅ 買い物")).toBeInTheDocument();
      expect(
        screen.queryByPlaceholderText(TITLE_PLACEHOLDER),
      ).not.toBeInTheDocument();
      expect(openForm()).toHaveValue("");
    });

    it("IME の変換を確定する Enter では作成しない", () => {
      render(<TodoListManagementPage />);
      const input = openForm();
      fireEvent.change(input, { target: { value: "買い物" } });
      fireEvent.keyDown(input, { key: "Enter", isComposing: true });

      expect(mockSaveTodoListsToLocal).not.toHaveBeenCalled();
      expect(getTitleInput()).toHaveValue("買い物");
    });

    it("空白だけの名前では作成せず、フォームと入力を残す", () => {
      render(<TodoListManagementPage />);
      const input = openForm();
      fireEvent.change(input, { target: { value: "   " } });
      fireEvent.keyDown(input, { key: "Enter" });

      expect(mockSaveTodoListsToLocal).not.toHaveBeenCalled();
      expect(getTitleInput()).toHaveValue("   ");
    });

    it.each([
      [
        "キャンセルボタン",
        () => fireEvent.click(screen.getByText("キャンセル")),
      ],
      ["Escape", () => fireEvent.keyDown(getTitleInput(), { key: "Escape" })],
    ])("%s で保存せずに閉じ、開き直すと入力が空になる", (_, cancel) => {
      render(<TodoListManagementPage />);
      fireEvent.change(openForm(), { target: { value: "買い物" } });
      cancel();

      expect(
        screen.queryByPlaceholderText(TITLE_PLACEHOLDER),
      ).not.toBeInTheDocument();
      expect(mockSaveTodoListsToLocal).not.toHaveBeenCalled();
      expect(openForm()).toHaveValue("");
    });
  });

  describe("名前の編集", () => {
    it("編集を始めると、今の名前が入った入力欄へフォーカスする", () => {
      render(<TodoListManagementPage />);

      expect(startEdit("Inbox")).toHaveFocus();
    });

    it.each([
      ["blur", (input: HTMLElement) => fireEvent.blur(input)],
      [
        "Enter",
        (input: HTMLElement) => fireEvent.keyDown(input, { key: "Enter" }),
      ],
    ])("%s で確定し、1 回だけ保存して編集を終える", (_, commit) => {
      render(<TodoListManagementPage />);
      const input = startEdit("Inbox");
      fireEvent.change(input, { target: { value: "  Work  " } });
      commit(input);

      expect(mockSaveTodoListsToLocal).toHaveBeenCalledTimes(1);
      expect(mockSaveTodoListsToLocal).toHaveBeenCalledWith([
        expect.objectContaining({ id: "list-1", title: "Work" }),
        expect.objectContaining({ id: "list-2", title: "Home" }),
      ]);
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
      expect(screen.getByText("✅ Work")).toBeInTheDocument();
    });

    it("IME の変換を確定する Enter では確定しない", () => {
      render(<TodoListManagementPage />);
      const input = startEdit("Inbox");
      fireEvent.change(input, { target: { value: "仕事" } });
      fireEvent.keyDown(input, { key: "Enter", isComposing: true });

      expect(mockSaveTodoListsToLocal).not.toHaveBeenCalled();
      expect(screen.getByRole("textbox")).toHaveValue("仕事");
    });

    it("Escape で変更を捨て、編集し直すと元の名前から始まる", () => {
      render(<TodoListManagementPage />);
      const input = startEdit("Inbox");
      fireEvent.change(input, { target: { value: "Work" } });
      fireEvent.keyDown(input, { key: "Escape" });

      expect(mockSaveTodoListsToLocal).not.toHaveBeenCalled();
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
      expect(startEdit("Inbox")).toHaveValue("Inbox");
    });

    it("空白だけの名前で確定すると、保存せずに元の名前へ戻る", () => {
      render(<TodoListManagementPage />);
      const input = startEdit("Inbox");
      fireEvent.change(input, { target: { value: "   " } });
      fireEvent.blur(input);

      expect(mockSaveTodoListsToLocal).not.toHaveBeenCalled();
      expect(screen.getByText("✅ Inbox")).toBeInTheDocument();
    });

    it("別のリストの編集へ移ると、前のリストの変更を blur で確定してから切り替える", () => {
      render(<TodoListManagementPage />);
      const input = startEdit("Inbox");
      fireEvent.change(input, { target: { value: "Work" } });
      fireEvent.blur(input);
      const nextInput = startEdit("Home");

      expect(screen.getByText("✅ Work")).toBeInTheDocument();
      expect(nextInput).toHaveFocus();
      expect(mockSaveTodoListsToLocal).toHaveBeenCalledTimes(1);
    });

    it("作成フォームを開いたまま名前を編集しても、フォームの入力は変わらない", () => {
      render(<TodoListManagementPage />);
      fireEvent.change(openForm(), { target: { value: "買い物" } });
      const input = startEdit("Inbox");
      fireEvent.change(input, { target: { value: "Work" } });
      fireEvent.blur(input);

      expect(getTitleInput()).toHaveValue("買い物");
      expect(screen.getByText("✅ Work")).toBeInTheDocument();
    });
  });
});
