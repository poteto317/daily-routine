import {
  anyField,
  arrayField,
  objectField,
} from "../state/transferPayloadRestore";

describe("anyField", () => {
  it("空文字も値として扱い、検証後の復元で保存する", () => {
    const save = jest.fn();
    const field = anyField("a", save);
    const payload = { a: "" };
    expect(field.hasValue(payload)).toBe(true);
    field.validate(payload);
    expect(save).not.toHaveBeenCalled();
    field.restore(payload);
    expect(save).toHaveBeenCalledWith("");
  });

  it("値があれば保存する", () => {
    const save = jest.fn();
    anyField("a", save).restore({ a: 1 });
    expect(save).toHaveBeenCalledWith(1);
  });

  it("キーが無ければ保存しない", () => {
    // 旧バージョンのファイルには存在しないキーがある。
    // 既定値で上書きすると手元のデータを消してしまう。
    const save = jest.fn();
    anyField("a", save).restore({});
    expect(save).not.toHaveBeenCalled();
  });

  it("null は保存しない", () => {
    const save = jest.fn();
    anyField("a", save).restore({ a: null });
    expect(save).not.toHaveBeenCalled();
  });

  it("空配列は保存する", () => {
    // 明示的な空はユーザーが全削除した結果として尊重する
    const save = jest.fn();
    anyField("a", save).restore({ a: [] });
    expect(save).toHaveBeenCalledWith([]);
  });

  it("false や 0 も保存する", () => {
    // 値の有無を truthy 判定にすると、正当な値を取りこぼす
    const saveFalse = jest.fn();
    anyField("a", saveFalse).restore({ a: false });
    expect(saveFalse).toHaveBeenCalledWith(false);

    const saveZero = jest.fn();
    anyField("a", saveZero).restore({ a: 0 });
    expect(saveZero).toHaveBeenCalledWith(0);
  });

  it("形を問わないので検証では何も起きない", () => {
    expect(() => anyField("a", jest.fn()).validate({ a: "x" })).not.toThrow();
  });
});

describe("arrayField", () => {
  it("形式エラーの既定文に項目名を使う", () => {
    const field = arrayField("sample", jest.fn());
    expect(() => field.validate({ sample: {} })).toThrow(
      "Invalid sample data format",
    );
  });

  it("配列なら保存する", () => {
    const save = jest.fn();
    const field = arrayField("a", save, "boom");
    field.validate({ a: [1] });
    field.restore({ a: [1] });
    expect(save).toHaveBeenCalledWith([1]);
  });

  it("配列でなければ検証でエラーにする", () => {
    expect(() =>
      arrayField("a", jest.fn(), "boom").validate({ a: "x" }),
    ).toThrow("boom");
  });

  it.each([{}, { a: undefined }, { a: null }])(
    "値が無ければ検証も保存もしない %j",
    (payload) => {
      const save = jest.fn();
      const field = arrayField("a", save, "boom");
      expect(field.hasValue(payload)).toBe(false);
      expect(() => field.validate(payload)).not.toThrow();
      field.restore(payload);
      expect(save).not.toHaveBeenCalled();
    },
  );

  it("検証と保存が分かれている（保存単体では投げない）", () => {
    // 分かれていないと、書き込む前に全項目を検証しきれない
    expect(() =>
      arrayField("a", jest.fn(), "boom").restore({ a: "x" }),
    ).not.toThrow();
  });

  it("要素の検証を渡すと、条件を満たさない要素があればエラーにする", () => {
    // 配列であることしか見ないと、形の壊れた記録がそのまま保存され、
    // 一覧を組み立てる箇所で例外になる
    const field = arrayField("a", jest.fn(), "boom", {
      isValidItem: (item) => typeof item === "number",
    });

    expect(() => field.validate({ a: [1, "x"] })).toThrow("boom");
  });

  it("要素の検証を渡しても、すべて満たせば通る", () => {
    const save = jest.fn();
    const field = arrayField("a", save, "boom", {
      isValidItem: (item) => typeof item === "number",
    });

    expect(() => field.validate({ a: [1, 2] })).not.toThrow();
    field.restore({ a: [1, 2] });
    expect(save).toHaveBeenCalledWith([1, 2]);
  });

  it("要素の検証を渡さなければ従来どおり配列かどうかだけを見る", () => {
    const field = arrayField("a", jest.fn(), "boom");

    expect(() => field.validate({ a: [1, "x", null] })).not.toThrow();
  });
});

describe("objectField", () => {
  it("形式エラーの既定文に項目名を使う", () => {
    const field = objectField("sample", jest.fn());
    expect(() => field.validate({ sample: [] })).toThrow(
      "Invalid sample data format",
    );
  });

  it("オブジェクトなら保存する", () => {
    const save = jest.fn();
    const field = objectField("a", save, "boom");
    field.validate({ a: { x: 1 } });
    field.restore({ a: { x: 1 } });
    expect(save).toHaveBeenCalledWith({ x: 1 });
  });

  it("配列はオブジェクトとして扱わない", () => {
    // 履歴は月をキーにしたオブジェクト。配列を受け入れると壊れた形で保存される
    expect(() =>
      objectField("a", jest.fn(), "boom").validate({ a: [] }),
    ).toThrow("boom");
  });

  it("文字列はエラーにする", () => {
    expect(() =>
      objectField("a", jest.fn(), "boom").validate({ a: "x" }),
    ).toThrow("boom");
  });

  it.each([{}, { a: undefined }, { a: null }])(
    "値が無ければ検証も保存もしない %j",
    (payload) => {
      const save = jest.fn();
      const field = objectField("a", save, "boom");
      expect(field.hasValue(payload)).toBe(false);
      expect(() => field.validate(payload)).not.toThrow();
      field.restore(payload);
      expect(save).not.toHaveBeenCalled();
    },
  );
});
