import {
  cloneDefaultValue,
  parseStorageValue,
} from "@/lib/storage/core-modules/storageValueGuard";

describe("parseStorageValue", () => {
  describe("defaultValueが配列の場合", () => {
    it("配列ならパース結果を返す", () => {
      expect(parseStorageValue("[]", [])).toEqual([]);
      expect(parseStorageValue("[1,2]", [])).toEqual([1, 2]);
    });

    it.each([
      ["null", "null"],
      ["プレーンオブジェクト", '{"a":1}'],
      ["数値", "42"],
      ["文字列", '"broken"'],
      ["真偽値", "true"],
    ])("%sならデフォルト値を返す", (_label, data) => {
      expect(parseStorageValue(data, [])).toEqual([]);
    });
  });

  describe("defaultValueがプレーンオブジェクトの場合", () => {
    it("プレーンオブジェクトならパース結果を返す", () => {
      expect(parseStorageValue("{}", {})).toEqual({});
      expect(parseStorageValue('{"a":1}', { b: 2 })).toEqual({ a: 1 });
    });

    it("配列はデフォルト値を返す（typeofはobjectだが形が異なる）", () => {
      expect(parseStorageValue("[]", {})).toEqual({});
    });

    it.each([
      ["null", "null"],
      ["数値", "42"],
      ["文字列", '"broken"'],
      ["真偽値", "true"],
    ])("%sならデフォルト値を返す", (_label, data) => {
      expect(parseStorageValue(data, {})).toEqual({});
    });
  });

  describe("defaultValueがnullの場合", () => {
    it("期待する形が定まらないためパース結果を返す", () => {
      expect(parseStorageValue("null", null)).toBeNull();
      expect(parseStorageValue('{"a":1}', null)).toEqual({ a: 1 });
      expect(parseStorageValue("[1]", null)).toEqual([1]);
      expect(parseStorageValue("42", null)).toBe(42);
    });
  });

  describe("defaultValueがプリミティブの場合", () => {
    it("既存挙動を維持するためパース結果を返す", () => {
      expect(parseStorageValue('"value"', "")).toBe("value");
      expect(parseStorageValue("1", 0)).toBe(1);
      expect(parseStorageValue("null", 0)).toBeNull();
    });
  });

  it("dataがnullならデフォルト値を返す", () => {
    expect(parseStorageValue(null, { a: 1 })).toEqual({ a: 1 });
  });

  it("dataが空文字ならデフォルト値を返す", () => {
    expect(parseStorageValue("", [])).toEqual([]);
  });

  it("不正なJSONは例外を投げる（呼び出し元のtry/catchに委ねる）", () => {
    expect(() => parseStorageValue("{broken", {})).toThrow();
  });

  describe("フォールバック時にdefaultValueを共有しない", () => {
    // 呼び出し元(storageMutations等)は取得結果へ直接pushするため、
    // defaultValueを参照のまま返すとモジュールレベルの共有定数が汚染され、
    // 以降の取得結果に前回のデータが混入してしまう。

    it("dataが無い場合、返り値を変更してもdefaultValueは変わらない", () => {
      const defaultValue: Record<string, string[]> = {};

      const result = parseStorageValue(null, defaultValue);
      result["2026-01-01"] = ["朝食"];

      expect(defaultValue).toEqual({});
    });

    it("形が一致しない場合、返り値を変更してもdefaultValueは変わらない", () => {
      const defaultValue: Record<string, string[]> = {};

      const result = parseStorageValue("null", defaultValue);
      result["2026-01-01"] = ["朝食"];

      expect(defaultValue).toEqual({});
    });

    it("ネストしたオブジェクトも共有しない", () => {
      const defaultValue = { expenses: {} as Record<string, number[]> };

      const result = parseStorageValue(null, defaultValue);
      result.expenses["2026-01"] = [100];

      expect(defaultValue.expenses).toEqual({});
    });
  });
});

describe("cloneDefaultValue", () => {
  it("オブジェクトは複製して返す", () => {
    const value = { a: 1 };

    expect(cloneDefaultValue(value)).not.toBe(value);
    expect(cloneDefaultValue(value)).toEqual(value);
  });

  it("配列は複製して返す", () => {
    const value = [1, 2];

    expect(cloneDefaultValue(value)).not.toBe(value);
    expect(cloneDefaultValue(value)).toEqual(value);
  });

  it("ネストした値も複製する", () => {
    const value = { nested: { a: 1 } };

    expect(cloneDefaultValue(value).nested).not.toBe(value.nested);
  });

  it("nullとプリミティブはそのまま返す", () => {
    expect(cloneDefaultValue(null)).toBeNull();
    expect(cloneDefaultValue(42)).toBe(42);
    expect(cloneDefaultValue("x")).toBe("x");
  });
});
