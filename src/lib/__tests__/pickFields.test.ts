import { pickFields } from "../pickFields";

describe("pickFields", () => {
  it("公開項目の順序と参照を保持し、未指定の項目も残す", () => {
    const source: {
      value: object;
      optional?: string;
      extra: string;
      flag: boolean;
    } = { value: {}, extra: "private", flag: false };
    const result = pickFields(source, "flag", "optional", "value");
    const optional: { optional: string | undefined } = result;
    expect(Object.keys(result)).toEqual(["flag", "optional", "value"]);
    expect(result.value).toBe(source.value);
    expect(result.flag).toBe(false);
    expect(optional.optional).toBeUndefined();
    expect(result).not.toBe(source);
  });
  it("指定していないプロパティを読み取らない", () => {
    const source = {
      id: 0,
      get unused() {
        throw new Error("unused");
      },
    };
    expect(pickFields(source, "id")).toEqual({ id: 0 });
  });
});
