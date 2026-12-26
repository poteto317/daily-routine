# Jest の変換設定を Windows のパス区切りにも一致させる

カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/146?project=8

## 現状

`jest.config.ts` の `transform` には、`.js` を ts-jest で変換するキーが 2 つある。

- `(src/service-worker|tools)/.+\.js$`: Service Worker とツールの自前のコード
- `node_modules/(react-chartjs-2|image-dimensions)/.+\.js$`: ESM のみで配布される依存

Jest は `transform` のキーを、OS の区切り文字のままの絶対パスと照合する。`transformIgnorePatterns` などと違い、`/` を Windows の `\` に読み替えない（jest-config 30 の `normalize` の実装で確認）。
このため Windows では 2 つのキーがどのファイルにも一致せず、約 30 のテストスイートが ESM の読み込みエラーで失敗する。CI と同じ Linux では起きない。

## 決めたこと

1. 2 つのキーの区切りを `[/\\]`（文字列リテラルでは `[/\\\\]`）にし、`/` と `\` の両方に一致させる。実行環境で分岐させない。
2. Linux で変換の対象になるファイルは変えない。
3. `transformIgnorePatterns`・`testPathIgnorePatterns`・`moduleNameMapper` は変えない。前の 2 つは Jest が区切りを読み替え、`moduleNameMapper` は import の指定（常に `/`）と照合される。
4. どちらの OS で実行しても退行を検出できるよう、2 種類の区切りのパスを文字列で用意し、`jest.config.ts` のキーと照合する契約テストを `src/__tests__/jestTransformConfig.contract.test.ts` に足す。

## 範囲に含めないこと

- 変換設定とは別の理由で Windows で失敗している 3 件（`proxyCsp` 1 件、`serviceWorkerRegistration` 2 件）。

## 受け入れ条件

- Windows の `npm test` で、ESM の読み込みエラーによるスイートの失敗が無くなる。
- `/` 区切りと `\` 区切りのどちらでも、対象のパスは 2 つのキーのどちらかに一致し、対象外の `.js` の代表例（`src/lib/example.js`、`node_modules/react/index.js`）は一致しない。名前が `tools` で終わるフォルダを含む依存（`@adobe/css-tools` など）は今と同じく 1 つ目のキーに一致するが、`transformIgnorePatterns` が変換から除く。
- キーを `/` だけに戻すと、契約テストが失敗する。
