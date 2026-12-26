/**
 * @jest-environment node
 */
import config from "../../jest.config";

// jest.config.ts の transform のキーの契約テスト。
// Jest は transform のキーを、OS の区切り文字のままの絶対パスと照合する（ほかのパスの設定と違い、読み替えない）。
// 「/」だけで書くと Windows で変換の対象から外れ、ESM の読み込みに失敗する。
// どちらの OS で実行しても検出できるよう、両方の区切りのパスを文字列で用意して照合する。

const patterns = Object.keys(config.transform ?? {}).map(
  (key) => new RegExp(key),
);
const matchesTransformKey = (file: string) =>
  patterns.some((pattern) => pattern.test(file));

const toPosixPath = (file: string) => `/repo/${file}`;
const toWindowsPath = (file: string) =>
  `C:\\repo\\${file.replaceAll("/", "\\")}`;

describe("jest.config.ts の transform のキー", () => {
  it.each([
    ["src/service-worker/custom-sw.js", true],
    ["src/service-worker/custom-sw/jstDate.js", true],
    ["tools/iconMaskablePadding.js", true],
    ["tools/fcm-sw/buildFirebaseMessagingSw.js", true],
    ["node_modules/react-chartjs-2/dist/index.js", true],
    ["node_modules/image-dimensions/index.js", true],
    ["src/lib/storage.ts", true],
    ["src/lib/example.js", false],
    ["node_modules/react/index.js", false],
  ])("%s は、どちらの区切りでもキーに一致するかが %s", (file, expected) => {
    expect(matchesTransformKey(toPosixPath(file))).toBe(expected);
    expect(matchesTransformKey(toWindowsPath(file))).toBe(expected);
  });
});
