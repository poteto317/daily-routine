import { fireEvent, render, screen } from "@testing-library/react";
import { TodoEditingTitleInput } from "../TodoEditingTitleInput";

const props = {
  readTitleAction: jest.fn(() => "牛乳"),
  onChangeTitleAction: jest.fn(),
  onCommitAction: jest.fn(),
  onCancelAction: jest.fn(),
};
const input = () => screen.getByRole("textbox");

beforeEach(() => {
  jest.clearAllMocks();
});

describe("TodoEditingTitleInput", () => {
  it("最初の値を読み、入力を表示と確定用の文字の両方へ書く", () => {
    render(<TodoEditingTitleInput {...props} />);
    expect(input()).toHaveValue("牛乳");
    fireEvent.change(input(), { target: { value: "豆乳" } });
    expect(input()).toHaveValue("豆乳");
    expect(props.onChangeTitleAction.mock.calls).toEqual([["豆乳"]]);
  });

  it("描画し直されても、入力中の文字を替えない", () => {
    const { rerender } = render(
      <TodoEditingTitleInput {...props} aria-label="牛乳を編集" />,
    );
    fireEvent.change(input(), { target: { value: "豆乳" } });
    rerender(
      <TodoEditingTitleInput
        {...props}
        readTitleAction={() => "別の名前"}
        aria-label="別の名前を編集"
      />,
    );
    expect(input()).toHaveValue("豆乳");
  });

  it("Enter とフォーカスが外れたときに確定する", () => {
    render(<TodoEditingTitleInput {...props} />);
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(props.onCommitAction).toHaveBeenCalledTimes(1);
    fireEvent.blur(input());
    expect(props.onCommitAction).toHaveBeenCalledTimes(2);
  });

  it("日本語の変換中の Enter では確定しない", () => {
    render(<TodoEditingTitleInput {...props} />);
    fireEvent.keyDown(input(), { key: "Enter", isComposing: true });
    expect(props.onCommitAction).not.toHaveBeenCalled();
  });

  it("Escape で取り消す", () => {
    render(<TodoEditingTitleInput {...props} />);
    fireEvent.keyDown(input(), { key: "Escape" });
    expect(props.onCancelAction).toHaveBeenCalledTimes(1);
    expect(props.onCommitAction).not.toHaveBeenCalled();
  });
});
