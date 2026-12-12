# agent API キーの読み取り専用スコープ 設計

- 対象カード: スクラムかんばん #79（#52 からの切り出し）
- 作成日: 2026-12-13

## 要件

キー発行時に読み取り専用を選べるようにし、読み取り専用キーでの書き込み API を拒否する。

## 決めたこと

1. **データ形式。** `apiKeys/{keyHash}` に任意の欄 `scope` を足す。読み取り専用キーだけ `scope: "read"` を書く。読み書き可のキーは `scope` を書かない（現行と同じ形式）。
2. **サーバーの解釈。** `scope` の欄が無ければ読み書き可。欄があれば、値が何であっても読み取り専用とする（未知の値を書き込み可にしない）。欄の無い既存キーは読み書き可のまま（既存の利用を壊さない。有効期限 90 日で入れ替わる）。
3. **拒否の判定。** 読み取り専用キーで許可するのは、ルートの操作が `list` のものだけ（許可リスト）。それ以外は HTTP 403、`{ error: { code: "read_only_key", message } }`。将来の操作が増えても、既定では拒否される。
4. **判定の順序。** 認証（401）→ ルート解決（404 / 405 / 400）→ スコープ確認（403）→ 操作の実行。403 の場合、ユーザーの同期データは読まず、書かない。`lastUsedAt` は認証の時点で更新される（拒否された要求も「使用」に含める）。
5. **ルール。** `firestore.rules` の `apiKeys` の `create` は、`scope` が無いか、`"read"` のときだけ許可する。`hasOnly` に `scope` を足す。`update` は禁止のままなので、既存ドキュメントの `scope` は更新できない（所有者による削除と再作成は防がない）。
6. **画面。** API キー欄の発行ボタンの上に、チェックボックス「読み取り専用のキーにする」を置く（初期値はオフ）。発行・再発行の時点の値を使う。処理中は操作できない。発行直後の表示に、そのキーの権限（読み取り専用 / 読み書き可）を必ず出す（再発行でチェックを忘れた場合に気付けるようにする）。
7. **デプロイの順序。** 安全のために必要なのは「Functions → Firestore ルール」の順。ルールを先に出すと、`scope` を見ない古い Functions で読み取り専用キーが書き込める。クライアントはいつ出てもよい: ルールが古い間は `hasOnly` が `scope` 付きの作成を拒むため、読み取り専用の発行がエラーになるだけで、書き込み可のキーは発行されない（再発行はバッチなので旧キーも残る）。
8. **ロールバック。** `scope` を判定しない版の Functions へ戻すと、発行済みの読み取り専用キーで書き込める。戻す前に読み取り専用キーを失効させる。7 と 8 は `firebase-functions/README.md` と PR 本文に書く。

## 変更するファイル

- `firebase-functions/src/agentApi/apiKeyLookup.ts`: 戻り値を `{ uid, readOnly } | null` にする（関数名は `resolveApiKey` に改める）。
- `firebase-functions/src/agentApi/handlerDeps.ts` / `firestoreDeps.ts` / `authenticate.ts`: `resolveKey` として同じ型を通す。
- `firebase-functions/src/agentApi/handler.ts`: ルート解決の後にスコープを確認する。
- `firebase-functions/src/agentApi/errors.ts`: `readOnlyKey()` を足す。
- `firestore.rules` と `src/features/api-key/__tests__/rulesConsistency.test.ts`。
- `src/features/api-key/`: `apiKeyRepository.ts` / `apiKeyService.ts` / `useApiKeyCommands.ts` / `useApiKeyState.ts` / `components/` / `locales/ja.json`。
- `firebase-functions/README.md`、`docs/03-testing/test-matrix.md`。

## テスト

- サーバー: `scope` なし / `"read"` / 未知の値（`"write"`、`null`、数値）の解決。読み取り専用キーで `list` は成功し、`create` / `update` / `remove` は 403 で、書き込みが呼ばれないこと。不正な body の create / update も 400 ではなく 403 になること（判定の順序を固定する）。通常キーは従来どおり。
- クライアント: 読み取り専用を選ぶと `scope: "read"` を保存し、選ばないと `scope` の欄を書かないこと。チェックボックスの値が発行に渡ること。
- ルール: `rulesConsistency.test.ts` の期待文字列を更新する。可能ならエミュレーターで `scope` の可否を確かめる。確かめられない場合は、デプロイ後の確認手順（`scope` なし・`"read"`・他の値の create の可否）を PR 本文に書く。
- 既存のテスト、lint、型チェック、ビルドが通ること。

## 非対象

- リソースごとの権限、複数キーの併存。
- 発行済みキーのスコープを画面に常時表示すること。
- 既存キーのデータ移行。
