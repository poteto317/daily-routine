# Jest の変換設定を Windows のパス区切りに対応させる 実装プラン

**Goal:** `jest.config.ts` の `transform` の 2 つのキーを、`/` と `\` の両方の区切りに一致させる。

**設計書:** `docs/superpowers/specs/2026-12-26-jest-transform-windows-design.md`

**気をつける知見:** L-8395（文字列リテラルの `[\\/]` は `\` に一致しない。`[/\\\\]` と書く）

## タスク 1: 契約テストを足す

- [x] `src/__tests__/jestTransformConfig.contract.test.ts` を作る。

```ts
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
```

- [x] `npx jest src/__tests__/jestTransformConfig.contract.test.ts` を実行し、`.js` の対象 6 件が Windows の区切りで失敗することを確かめる。

## タスク 2: キーを直す

- [x] `jest.config.ts` の 2 つのキーを次のように変え、理由のコメントを添える。設定の中身（ts-jest と tsconfig）は変えない。

```ts
    // transform のキーは OS の区切り文字のままのパスと照合されるので、「/」と「\」の両方に一致させる
    "(src[/\\\\]service-worker|tools)[/\\\\].+\\.js$": [
    // ESM のみで配布される依存を CommonJS に変換して読み込む
    "node_modules[/\\\\](react-chartjs-2|image-dimensions)[/\\\\].+\\.js$": [
```

- [x] タスク 1 のテストが通ることを確かめる。

## タスク 3: 検証

- [x] Windows で、変更前に読み込めなかったスイートを含む全テストを実行し、残る失敗が設計書の「範囲に含めないこと」の 3 件だけであることを確かめる。
- [x] `npm run lint`、`npm run typecheck`、`npm run build` が通ることを確かめる。
