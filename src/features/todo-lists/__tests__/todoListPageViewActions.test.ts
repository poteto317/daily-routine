import { addTodoItemFromDetailInput } from "../todoListPageViewActions";
import { normalizeTitle } from "../todoListTitleNormalization";

jest.mock("../todoListTitleNormalization", () => ({
  normalizeTitle: jest.fn(),
}));

describe("addTodoItemFromDetailInput", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const real = jest.requireActual<
      typeof import("../todoListTitleNormalization")
    >("../todoListTitleNormalization");
    (normalizeTitle as jest.Mock).mockImplementation(real.normalizeTitle);
  });

  it("入力値から Todo 追加を実行し、成功時に入力をリセットする", () => {
    const onAdd = jest.fn();
    const clearInput = jest.fn();
    const blurInput = jest.fn();

    expect(
      addTodoItemFromDetailInput({
        inputText: " New Task ",
        onAdd,
        clearInput,
        blurInput,
      }),
    ).toBe(true);

    expect(onAdd).toHaveBeenCalledWith("New Task");
    expect(clearInput).toHaveBeenCalled();
    expect(blurInput).toHaveBeenCalled();
  });

  it("空白のみの入力では追加せず false を返す", () => {
    const onAdd = jest.fn();
    const clearInput = jest.fn();
    const blurInput = jest.fn();

    expect(
      addTodoItemFromDetailInput({
        inputText: "   ",
        onAdd,
        clearInput,
        blurInput,
      }),
    ).toBe(false);

    expect(onAdd).not.toHaveBeenCalled();
    expect(clearInput).not.toHaveBeenCalled();
    expect(blurInput).not.toHaveBeenCalled();
  });

  it("入力値の前後の空白をトリムして追加する", () => {
    const onAdd = jest.fn();

    addTodoItemFromDetailInput({
      inputText: "  trimmed task  ",
      onAdd,
      clearInput: jest.fn(),
      blurInput: jest.fn(),
    });

    expect(onAdd).toHaveBeenCalledWith("trimmed task");
  });

  it("空文字の入力では追加せず false を返す", () => {
    const onAdd = jest.fn();

    expect(
      addTodoItemFromDetailInput({
        inputText: "",
        onAdd,
        clearInput: jest.fn(),
        blurInput: jest.fn(),
      }),
    ).toBe(false);

    expect(onAdd).not.toHaveBeenCalled();
  });

  it("追加成功後に clearInput と blurInput を両方呼ぶ", () => {
    const clearInput = jest.fn();
    const blurInput = jest.fn();

    addTodoItemFromDetailInput({
      inputText: "task",
      onAdd: jest.fn(),
      clearInput,
      blurInput,
    });

    expect(clearInput).toHaveBeenCalledTimes(1);
    expect(blurInput).toHaveBeenCalledTimes(1);
  });

  it("addTodoItemFromDetailInput は normalizeTitle に委譲する", () => {
    const onAdd = jest.fn();
    (normalizeTitle as jest.Mock).mockReturnValue("NormalizedTask");

    addTodoItemFromDetailInput({
      inputText: "  raw input  ",
      onAdd,
      clearInput: jest.fn(),
      blurInput: jest.fn(),
    });

    expect(normalizeTitle).toHaveBeenCalledWith("  raw input  ");
    expect(onAdd).toHaveBeenCalledWith("NormalizedTask");
  });

  it("normalizeTitle が null を返すと onAdd を呼ばずに false を返す", () => {
    const onAdd = jest.fn();
    (normalizeTitle as jest.Mock).mockReturnValue(null);

    const result = addTodoItemFromDetailInput({
      inputText: "   ",
      onAdd,
      clearInput: jest.fn(),
      blurInput: jest.fn(),
    });

    expect(result).toBe(false);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("全角スペースのみの入力も空白として扱われ、追加せず false を返す", () => {
    const onAdd = jest.fn();

    expect(
      addTodoItemFromDetailInput({
        inputText: "　　",
        onAdd,
        clearInput: jest.fn(),
        blurInput: jest.fn(),
      }),
    ).toBe(false);

    expect(onAdd).not.toHaveBeenCalled();
  });

  it("前後に全角スペースを含む入力は前後だけがトリムされ、中間の全角スペースは保持される", () => {
    const onAdd = jest.fn();

    addTodoItemFromDetailInput({
      inputText: "　task　a　",
      onAdd,
      clearInput: jest.fn(),
      blurInput: jest.fn(),
    });

    expect(onAdd).toHaveBeenCalledWith("task　a");
  });
});
