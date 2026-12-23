import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  findListTitleInput,
  renderTodoListDetail,
} from "../__fixtures__/renderTodoListDetail";

const mockItemRendered = jest.fn();
jest.mock("../SortableTodoListItem", () => {
  const { SortableTodoListItem: Item } = jest.requireActual<
    typeof import("../SortableTodoListItem")
  >("../SortableTodoListItem");
  return {
    SortableTodoListItem: (props: Parameters<typeof Item>[0]) => {
      mockItemRendered();
      return <Item {...props} />;
    },
  };
});

beforeEach(() => {
  localStorage.clear();
  renderTodoListDetail();
});

it.each<[string, () => Promise<HTMLElement>]>([
  [
    "追加欄",
    async () => {
      const input = screen.getByPlaceholderText("Todoを追加...");
      await userEvent.click(input);
      return input;
    },
  ],
  [
    "項目の編集",
    async () => {
      await userEvent.click(
        screen.getAllByRole("button", { name: "アクションメニュー" })[0],
      );
      await userEvent.click(screen.getByText(/✏️ 編集/));
      return screen.getByRole("textbox", { name: /のタイトルを編集/ });
    },
  ],
  [
    "リスト名の編集",
    async () => {
      await userEvent.click(
        screen.getByRole("button", { name: "リスト名を編集" }),
      );
      const input = findListTitleInput()!;
      await waitFor(() => expect(input).toHaveFocus());
      return input;
    },
  ],
])("%sに文字を入れても、項目を描画し直さない", async (_, open) => {
  // 包みが実物の代わりに使われていることを確かめておく
  expect(mockItemRendered).toHaveBeenCalled();
  const input = await open();
  mockItemRendered.mockClear();
  await userEvent.type(input, "あいう", { skipClick: true });
  expect((input as HTMLInputElement).value).toMatch(/あいう$/);
  expect(mockItemRendered).not.toHaveBeenCalled();
});
