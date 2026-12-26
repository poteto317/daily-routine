import { fireEvent, render, screen, within } from "@testing-library/react";
import { TodoListDetail } from "../TodoListDetail";
import { getTodoLists, saveTodoLists } from "../storage";
import type { TodoCategory, TodoListItem } from "../types";

const now = "2026-03-07T00:00:00.000Z";
const categories: TodoCategory[] = [
  { id: "work", name: "仕事", createdAt: now },
  { id: "home", name: "家", createdAt: now },
];

const item = (
  title: string,
  overrides: Partial<TodoListItem> = {},
): TodoListItem => ({
  id: title,
  title,
  isCompleted: false,
  createdAt: now,
  ...overrides,
});

const renderList = (items: TodoListItem[], hideCompleted = false) => {
  saveTodoLists([
    {
      id: "list-1",
      title: "リスト",
      items,
      hideCompleted,
      createdAt: now,
      updatedAt: now,
    },
  ]);
  render(
    <TodoListDetail
      listId="list-1"
      categories={categories}
      clipboardItems={[]}
      onSetClipboardAction={() => {}}
      onClearClipboardAction={() => {}}
    />,
  );
};

const row = (title: string) =>
  screen.getByText(title).closest("li") as HTMLElement;
const openMenu = (title: string) => {
  fireEvent.click(
    within(row(title)).getByRole("button", { name: "アクションメニュー" }),
  );
  return within(row(title)).getByRole("button", { name: /下に追加/ });
};
const clickInsertBelow = (title: string) => fireEvent.click(openMenu(title));
const form = () => screen.queryByRole("form", { name: "アイテムを挿入" });
const addWithForm = (title: string) => {
  const input = within(form()!).getByRole("textbox");
  fireEvent.change(input, { target: { value: title } });
  fireEvent.keyDown(input, { key: "Enter" });
};
const NEW = "新しい項目";
/** 画面に出ている順の題名 */
const shownTitles = (candidates: string[]) =>
  screen
    .getAllByText((text) => candidates.includes(text), { selector: "li *" })
    .map((element) => element.textContent);
const savedItem = () =>
  getTodoLists()[0].items.find(({ title }) => title === NEW);

describe("Todo の「下に追加」（実物の状態と保存）", () => {
  beforeEach(() => localStorage.clear());

  it("カテゴリと完了で並べ替わる一覧でも、選んだ項目のすぐ下に出る", () => {
    // 画面の順: 会議(仕事)・資料(仕事)・掃除(家)・済み
    renderList([
      item("会議", { categoryId: "work" }),
      item("済み", { isCompleted: true, categoryId: "work" }),
      item("掃除", { categoryId: "home" }),
      item("資料", { categoryId: "work" }),
    ]);

    clickInsertBelow("会議");
    addWithForm(NEW);

    expect(shownTitles(["会議", "資料", "掃除", "済み", NEW])).toEqual([
      "会議",
      NEW,
      "資料",
      "掃除",
      "済み",
    ]);
    expect(savedItem()).toMatchObject({ categoryId: "work" });
    expect(form()).toBeNull();
  });

  it("子が見えている親の下では最初の子になる", () => {
    renderList([item("親"), item("子", { indent: 1 }), item("次")]);

    clickInsertBelow("親");
    addWithForm(NEW);

    expect(shownTitles(["親", "子", "次", NEW])).toEqual([
      "親",
      NEW,
      "子",
      "次",
    ]);
    expect(savedItem()).toMatchObject({ indent: 1 });
  });

  it("折りたたんだ親の下では、親と同じ深さですぐ下に出る", () => {
    renderList([item("親"), item("子", { indent: 1 }), item("次")]);
    fireEvent.click(
      within(row("親")).getByRole("button", { name: /折りたた/ }),
    );
    expect(screen.queryByText("子")).toBeNull();

    clickInsertBelow("親");
    addWithForm(NEW);

    expect(shownTitles(["親", "次", NEW])).toEqual(["親", NEW, "次"]);
    expect(savedItem()).not.toHaveProperty("indent");
    expect(getTodoLists()[0].items.map(({ title }) => title)).toEqual([
      "親",
      "子",
      NEW,
      "次",
    ]);
  });

  it("完了済みを隠していても、すぐ下に出る", () => {
    renderList(
      [
        item("親"),
        item("済みの子", { indent: 1, isCompleted: true }),
        item("孫", { indent: 2 }),
      ],
      true,
    );

    clickInsertBelow("親");
    addWithForm(NEW);

    expect(shownTitles(["親", "孫", NEW])).toEqual(["親", NEW, "孫"]);
  });

  it("完了済みの先頭の項目では押せない", () => {
    renderList([item("済み", { isCompleted: true })]);

    expect(openMenu("済み")).toBeDisabled();
  });

  it("対象を完了にするとフォームが消え、未完了に戻すと入力の途中から続けられる", () => {
    renderList([item("会議")]);
    clickInsertBelow("会議");
    fireEvent.change(within(form()!).getByRole("textbox"), {
      target: { value: "書きかけ" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "「会議」を完了にする" }),
    );

    expect(form()).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "「会議」を未完了に戻す" }),
    );

    expect(within(form()!).getByRole("textbox")).toHaveValue("書きかけ");
  });

  it("もう一度押すと閉じ、別の項目で押すとその下へ移り、✕ で閉じる", () => {
    renderList([item("会議"), item("資料")]);

    clickInsertBelow("会議");
    expect(row("会議").nextElementSibling).toContainElement(form());

    clickInsertBelow("資料");
    expect(row("資料").nextElementSibling).toContainElement(form());

    clickInsertBelow("資料");
    expect(form()).toBeNull();

    clickInsertBelow("会議");
    fireEvent.click(within(form()!).getByText("✕"));
    expect(form()).toBeNull();
  });
});
