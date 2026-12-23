import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  findListTitleInput,
  itemEditingInput,
  renderTodoListDetail,
} from "../__fixtures__/renderTodoListDetail";
import { getTodoLists } from "../storage";
import * as sync from "../sync";

const startItem = async (title: string) => {
  const row = screen
    .getByRole("button", { name: `「${title}」を完了にする` })
    .closest("li")!;
  await userEvent.click(
    row.querySelector<HTMLElement>('[aria-label="アクションメニュー"]')!,
  );
  await userEvent.click(screen.getByText(/✏️ 編集/));
  return itemEditingInput(title);
};
const startList = async () => {
  await userEvent.click(screen.getByRole("button", { name: "リスト名を編集" }));
  const input = findListTitleInput()!;
  await waitFor(() => expect(input).toHaveFocus());
  return input;
};

const targets = [
  {
    target: "項目",
    start: () => startItem("電池"),
    before: "電池",
    saved: () => getTodoLists()[0].items[2].title,
    editing: () =>
      screen.queryByRole("textbox", { name: /のタイトルを編集/ }) !== null,
  },
  {
    target: "リスト名",
    start: startList,
    before: "買い物",
    saved: () => getTodoLists()[0].title,
    editing: () => findListTitleInput() !== undefined,
  },
];
const commits: [string, (input: HTMLElement) => Promise<unknown>][] = [
  ["Enter", () => userEvent.keyboard("{Enter}")],
  [
    "フォーカスが外れる",
    async (input) => {
      act(() => input.blur());
    },
  ],
];

let save: jest.SpyInstance;
beforeEach(() => {
  localStorage.clear();
  save = jest.spyOn(sync, "saveTodoListsToLocal");
  renderTodoListDetail();
});
afterEach(() => {
  save.mockRestore();
});

describe.each(targets)(
  "$target の編集",
  ({ start, before, saved, editing }) => {
    it("今の名前から始まり、入力欄にフォーカスが入る", async () => {
      const input = await start();
      expect(input).toHaveValue(before);
      expect(input).toHaveFocus();
    });

    describe.each(commits)("%s で確定", (_, commit) => {
      it.each([
        ["別の名前", "新しい名前", "新しい名前", 1],
        ["同じ名前", before, before, 1],
        ["空", "", before, 0],
      ])("%s", async (_name, text, expected, times) => {
        const input = await start();
        await userEvent.clear(input);
        if (text) await userEvent.type(input, text);
        await commit(input);
        expect(save).toHaveBeenCalledTimes(times);
        expect(saved()).toBe(expected);
        expect(editing()).toBe(false);
      });
    });

    it("Escape で取り消すと保存せず、編集し直すと今の名前から始まる", async () => {
      await userEvent.type(await start(), "を消す{Escape}");
      expect(save).not.toHaveBeenCalled();
      expect(editing()).toBe(false);
      expect(await start()).toHaveValue(before);
    });
  },
);

it("確定の後に別の項目とリスト名を編集すると、それぞれの今の名前から始まる", async () => {
  await userEvent.type(await startItem("電池"), "2本{Enter}");
  const other = await startItem("食品");
  expect(other).toHaveValue("食品");
  await userEvent.type(other, "と日用品{Escape}");
  expect(await startItem("電池2本")).toHaveValue("電池2本");
  await userEvent.keyboard("{Escape}");
  expect(await startList()).toHaveValue("買い物");
});

it("編集中の項目が折りたたみで外れて戻っても、入力中の文字を残して確定できる", async () => {
  await userEvent.type(await startItem("牛乳"), "2本");
  // iPhone の Safari のように、ボタンを押してもフォーカスが移らない場合を再現する
  fireEvent.click(screen.getByRole("button", { name: "子Todoを折りたたむ" }));
  expect(
    screen.queryByRole("textbox", { name: /のタイトルを編集/ }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "子Todoを展開" }));
  expect(itemEditingInput("牛乳")).toHaveValue("牛乳2本");
  fireEvent.keyDown(itemEditingInput("牛乳"), { key: "Enter" });
  expect(getTodoLists()[0].items[1].title).toBe("牛乳2本");
});
