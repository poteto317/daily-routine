import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { TodoCategoryCreateForm } from "../TodoCategoryCreateForm";

const defaultProps = {
  inputRef: createRef<HTMLInputElement>(),
  nameInput: "",
  colorInput: undefined,
  onChangeNameAction: jest.fn(),
  onChangeColorAction: jest.fn(),
  onCreateAction: jest.fn(),
  onCancelAction: jest.fn(),
};

describe("TodoCategoryCreateForm", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("タイトルラベルと入力フィールドを表示する", () => {
    render(<TodoCategoryCreateForm {...defaultProps} />);
    expect(screen.getByText("新しいカテゴリを作成")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("カテゴリ名")).toBeInTheDocument();
  });

  it("色選択の radiogroup を表示する", () => {
    render(<TodoCategoryCreateForm {...defaultProps} />);
    expect(
      screen.getByRole("radiogroup", { name: "背景色" }),
    ).toBeInTheDocument();
  });

  it("作成・キャンセルボタンを表示する", () => {
    render(<TodoCategoryCreateForm {...defaultProps} />);
    expect(screen.getByText("作成")).toBeInTheDocument();
    expect(screen.getByText("キャンセル")).toBeInTheDocument();
  });

  it("入力内容が空のとき作成ボタンが disabled になる", () => {
    render(<TodoCategoryCreateForm {...defaultProps} nameInput="" />);
    expect(screen.getByText("作成")).toBeDisabled();
  });

  it("入力内容があるとき作成ボタンが有効になる", () => {
    render(<TodoCategoryCreateForm {...defaultProps} nameInput="仕事" />);
    expect(screen.getByText("作成")).not.toBeDisabled();
  });

  it("入力変更で onChangeNameAction が呼ばれる", () => {
    const onChangeNameAction = jest.fn();
    render(
      <TodoCategoryCreateForm
        {...defaultProps}
        onChangeNameAction={onChangeNameAction}
      />,
    );
    fireEvent.change(screen.getByPlaceholderText("カテゴリ名"), {
      target: { value: "テスト" },
    });
    expect(onChangeNameAction).toHaveBeenCalledWith("テスト");
  });

  it("色スウォッチ選択で onChangeColorAction が呼ばれる", () => {
    const onChangeColorAction = jest.fn();
    render(
      <TodoCategoryCreateForm
        {...defaultProps}
        onChangeColorAction={onChangeColorAction}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "赤" }));
    expect(onChangeColorAction).toHaveBeenCalledWith("bg-red-50");
  });

  it("作成ボタンクリックで onCreateAction が呼ばれる", () => {
    const onCreateAction = jest.fn();
    render(
      <TodoCategoryCreateForm
        {...defaultProps}
        nameInput="仕事"
        onCreateAction={onCreateAction}
      />,
    );
    fireEvent.click(screen.getByText("作成"));
    expect(onCreateAction).toHaveBeenCalledTimes(1);
  });

  it("キャンセルボタンクリックで onCancelAction が呼ばれる", () => {
    const onCancelAction = jest.fn();
    render(
      <TodoCategoryCreateForm
        {...defaultProps}
        onCancelAction={onCancelAction}
      />,
    );
    fireEvent.click(screen.getByText("キャンセル"));
    expect(onCancelAction).toHaveBeenCalledTimes(1);
  });

  it("Enter キーで onCreateAction が呼ばれる", () => {
    const onCreateAction = jest.fn();
    render(
      <TodoCategoryCreateForm
        {...defaultProps}
        nameInput="仕事"
        onCreateAction={onCreateAction}
      />,
    );
    fireEvent.keyDown(screen.getByPlaceholderText("カテゴリ名"), {
      key: "Enter",
    });
    expect(onCreateAction).toHaveBeenCalledTimes(1);
  });

  it("Escape キーで onCancelAction が呼ばれる", () => {
    const onCancelAction = jest.fn();
    render(
      <TodoCategoryCreateForm
        {...defaultProps}
        onCancelAction={onCancelAction}
      />,
    );
    fireEvent.keyDown(screen.getByPlaceholderText("カテゴリ名"), {
      key: "Escape",
    });
    expect(onCancelAction).toHaveBeenCalledTimes(1);
  });

  it("作成ボタンのクリックで入力欄からフォーカスが外れる（ソフトウェアキーボードを閉じるため）", () => {
    render(<TodoCategoryCreateForm {...defaultProps} nameInput="テスト" />);
    const input = screen.getByPlaceholderText("カテゴリ名");
    input.focus();
    expect(document.activeElement).toBe(input);

    fireEvent.click(screen.getByRole("button", { name: "作成" }));

    expect(document.activeElement).toBe(document.body);
  });

  it("Enterキーでの作成でも入力欄からフォーカスが外れる", () => {
    render(<TodoCategoryCreateForm {...defaultProps} nameInput="テスト" />);
    const input = screen.getByPlaceholderText("カテゴリ名");
    input.focus();

    fireEvent.keyDown(input, { key: "Enter" });

    expect(document.activeElement).toBe(document.body);
  });

  it("空欄でEnterを押しても作成されず、フォーカスも外れない", () => {
    // 作成ボタンは disabled で守られるが、Enterキー経路には元々ガードがない。
    // 何も作成されていないのにキーボードだけ閉じるのを防ぐ。
    render(<TodoCategoryCreateForm {...defaultProps} />);
    const input = screen.getByPlaceholderText("カテゴリ名");
    input.focus();

    fireEvent.keyDown(input, { key: "Enter" });

    expect(defaultProps.onCreateAction).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(input);
  });

  it("送信可否の判定が作成ボタンの活性状態とEnterキーの可否で一致する", () => {
    render(<TodoCategoryCreateForm {...defaultProps} nameInput="   " />);

    expect(screen.getByRole("button", { name: "作成" })).toBeDisabled();

    fireEvent.keyDown(screen.getByPlaceholderText("カテゴリ名"), {
      key: "Enter",
    });

    expect(defaultProps.onCreateAction).not.toHaveBeenCalled();
  });

  it("全角スペースのみでも作成できない（ハンドラ側の正規化と判定が一致する）", () => {
    render(<TodoCategoryCreateForm {...defaultProps} nameInput="　　" />);

    expect(screen.getByRole("button", { name: "作成" })).toBeDisabled();

    fireEvent.keyDown(screen.getByPlaceholderText("カテゴリ名"), {
      key: "Enter",
    });

    expect(defaultProps.onCreateAction).not.toHaveBeenCalled();
  });
});

it("変換中の Enter では作成せず、変換確定後は一度作成する", () => {
  const onCreateAction = jest.fn();
  render(
    <TodoCategoryCreateForm
      {...defaultProps}
      nameInput="仕事"
      onCreateAction={onCreateAction}
    />,
  );
  const input = screen.getByRole("textbox");
  fireEvent.keyDown(input, { key: "Enter", isComposing: true });
  expect(onCreateAction).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(onCreateAction).toHaveBeenCalledTimes(1);
});
