/** @jest-environment node */
// 実物の https はテストで読み込めない依存を持つため、HttpsError だけを差し替える
jest.mock("firebase-functions/v2/https", () => ({
  HttpsError: class extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

import { validateIdentifyRequest } from "../validateIdentifyRequest";

const MAX_BYTES = 2 * 1024 * 1024;
/** 先頭が JPEG のマジックバイトで、指定した長さの base64 を作る */
const jpeg = (length = 16): string => {
  const bytes = Buffer.alloc(length);
  bytes.set([0xff, 0xd8, 0xff]);
  return bytes.toString("base64");
};
const exercises = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `e${i}`, name: `種目${i}` }));
const input = (overrides: Record<string, unknown> = {}) => ({
  image: jpeg(),
  exercises: exercises(1),
  ...overrides,
});
const expectInvalid = (value: unknown) =>
  expect(() => validateIdentifyRequest(value)).toThrow(
    expect.objectContaining({ code: "invalid-argument" }),
  );

describe("validateIdentifyRequest", () => {
  it("正しい入力をそのまま返す", () => {
    expect(validateIdentifyRequest(input())).toEqual(input());
  });

  it("画像 2MB、種目 200 件、id と名前 200 文字までは通す", () => {
    const value = {
      image: jpeg(MAX_BYTES),
      exercises: [
        ...exercises(199),
        { id: "a".repeat(200), name: "あ".repeat(200) },
      ],
    };
    expect(validateIdentifyRequest(value)).toEqual(value);
  });

  it.each([
    ["入力がない", undefined],
    ["画像が 2MB を超える", input({ image: jpeg(MAX_BYTES + 1) })],
    ["画像が空", input({ image: "" })],
    [
      "画像が JPEG でない",
      input({ image: Buffer.from("GIF89a-image").toString("base64") }),
    ],
    ["画像が base64 でない", input({ image: `${jpeg()}!` })],
    ["画像が data URL", input({ image: `data:image/jpeg;base64,${jpeg()}` })],
    ["種目が空", input({ exercises: [] })],
    ["種目が 201 件", input({ exercises: exercises(201) })],
    ["id が空", input({ exercises: [{ id: "", name: "a" }] })],
    [
      "id が 201 文字",
      input({ exercises: [{ id: "a".repeat(201), name: "a" }] }),
    ],
    ["名前が空", input({ exercises: [{ id: "a", name: "" }] })],
    [
      "名前が 201 文字",
      input({ exercises: [{ id: "a", name: "a".repeat(201) }] }),
    ],
  ])("%s場合は invalid-argument にする", (_, value) => {
    expectInvalid(value);
  });
});
