import { isSameJson, revertChange } from "../revertChange";

const item = (id: string, name = id) => ({ id, name });
const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => item(id));

describe("revertChange", () => {
  it("後から変わっていなければ、削除前の値を返す", () => {
    const before = [a, b];
    expect(revertChange(before, [b], [{ ...b }])).toBe(before);
  });

  it("削除で何も変わっていなければ、今の値をそのまま返す", () => {
    const current = [c];
    expect(revertChange([a], [{ ...a }], current)).toBe(current);
  });

  it.each([
    ["後から足した要素を残す", [a, b, c], [a, c], [a, c, d], [a, b, c, d]],
    [
      "後からの編集を残す",
      [a, b],
      [b],
      [item("b", "新")],
      [a, item("b", "新")],
    ],
    ["後からの並べ替えを残す", [a, b, c], [a, c], [c, a], [c, a, b]],
    [
      "手前の要素が消えていれば、さらに手前の後に戻す",
      [a, b, c],
      [a, b],
      [a],
      [a, c],
    ],
    ["手前が何も残っていなければ先頭に戻す", [a, b], [a], [d], [b, d]],
    ["まとめて消した要素の順を保つ", [a, b, c], [c], [c, d], [a, b, c, d]],
    ["もう戻っている要素は足さない", [a, b], [b], [b, a], [b, a]],
  ])("%s", (_, before, after, current, expected) => {
    expect(revertChange(before, after, current)).toEqual(expected);
  });

  it("入力を変えない", () => {
    const current = [b, c];
    revertChange([a, b], [b], current);
    expect(current).toEqual([b, c]);
  });

  it("入れ子の一覧から消した要素を戻す", () => {
    const list = (items: object[], title = "買い物") => ({
      id: "l",
      title,
      items,
    });
    expect(
      revertChange([list([a, b])], [list([b])], [list([b, c], "新しい名前")]),
    ).toEqual([list([a, b, c], "新しい名前")]);
  });

  it("キーごとの記録では、ほかのキーの変更を残す", () => {
    expect(
      revertChange(
        { x: [a, b], y: [c] },
        { x: [b], y: [c] },
        { x: [b], y: [c, d] },
      ),
    ).toEqual({ x: [a, b], y: [c, d] });
  });

  it("キーごと消した後に、同じキーへ別の要素が足されていれば両方を残す", () => {
    expect(revertChange({ x: [a] }, {}, { x: [b] })).toEqual({ x: [a, b] });
    expect(revertChange({ x: [a] }, {}, { y: [b] })).toEqual({
      x: [a],
      y: [b],
    });
  });

  it("残りの要素が移ってキーが消えていても戻す", () => {
    expect(revertChange({ x: [a, b] }, { x: [b] }, { y: [b] })).toEqual({
      x: [a],
      y: [b],
    });
  });

  it("1 キー 1 件の記録は、後から入れ直したものを残す", () => {
    const current = { x: item("new") };
    expect(revertChange({ x: a }, {}, current)).toEqual(current);
  });

  it("旧形式（1 件のオブジェクト）を消した後に一覧になっていれば両方を残す", () => {
    expect(revertChange({ x: a }, {}, { x: [b] })).toEqual({ x: [a, b] });
  });

  it("削除のときに足された印を除き、書き換わっていれば残す", () => {
    const mark = { ...b, deleted: true };
    expect(revertChange([a], [a, mark], [a, mark, c])).toEqual([a, c]);
    const edited = { ...mark, name: "新" };
    expect(revertChange([a], [a, mark], [a, edited])).toEqual([a, edited]);
  });

  it("既にある要素に付いた印は、その項目だけを戻す", () => {
    const mark = { ...a, deleted: true };
    expect(revertChange([a], [mark], [mark, b])).toEqual([a, b]);
  });
});

describe("isSameJson", () => {
  it.each([
    [{ x: 1, y: [1] }, { y: [1], x: 1 }, true],
    [{ x: 1, y: undefined }, { x: 1 }, true],
    [[1, 2], [2, 1], false],
    [[], {}, false],
    [null, {}, false],
    [{ x: null }, {}, false],
  ])("%j と %j", (left, right, expected) => {
    expect(isSameJson(left, right)).toBe(expected);
  });
});
