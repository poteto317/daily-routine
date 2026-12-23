import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TodoListAddForm } from "../TodoListAddForm";

const onAddAction = jest.fn();
const input = () => screen.getByPlaceholderText("Todoを追加...");
const addButton = () => screen.getByRole("button", { name: "追加" });

beforeEach(() => {
  jest.clearAllMocks();
  render(<TodoListAddForm onAddAction={onAddAction} />);
});

describe("TodoListAddForm", () => {
  it("入力した文字を表示し、追加ボタンを有効にする", async () => {
    expect(addButton()).toBeDisabled();
    await userEvent.type(input(), "牛乳");
    expect(input()).toHaveValue("牛乳");
    expect(addButton()).toBeEnabled();
  });

  it.each([
    ["Enter", () => userEvent.keyboard("{Enter}")],
    ["追加ボタン", () => userEvent.click(addButton())],
  ])("%s で追加すると、空にしてフォーカスを外す", async (_, add) => {
    await userEvent.type(input(), " 牛乳 ");
    await add();
    expect(onAddAction.mock.calls).toEqual([["牛乳"]]);
    expect(input()).toHaveValue("");
    expect(input()).not.toHaveFocus();
  });

  it("空白だけのときは追加せず、文字とフォーカスを残す", async () => {
    await userEvent.type(input(), "  {Enter}");
    expect(addButton()).toBeDisabled();
    expect(onAddAction).not.toHaveBeenCalled();
    expect(input()).toHaveValue("  ");
    expect(input()).toHaveFocus();
  });

  it("日本語の変換中の Enter では追加しない", async () => {
    await userEvent.type(input(), "牛乳");
    fireEvent.keyDown(input(), { key: "Enter", isComposing: true });
    expect(onAddAction).not.toHaveBeenCalled();
    expect(input()).toHaveValue("牛乳");
  });
});
