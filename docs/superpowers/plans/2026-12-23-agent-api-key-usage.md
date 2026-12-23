# エージェント API で、利用時刻の更新を順番に待たない 実装プラン（#130）

設計: `docs/superpowers/specs/2026-12-23-agent-api-key-usage-design.md`

各タスクは、失敗するテストを先に書いて進める。コミットは最後にまとめて行う。場所はすべて `firebase-functions/src/agentApi/`。

## タスク 1: 利用時刻の更新を認証から分ける

- `apiKeyUsage.ts`（新規）: `recordKeyUse(db, keyHash, lastUsedAt): Promise<void>`。`lastUsedAt` を更新し、失敗は記録して投げない（今の `apiKeyLookup.ts` の処理を移す）
- このタスクは関数の追加だけにする。`apiKeyLookup.ts` から更新を消すのは、つなぎ替えと同時（タスク 3）
- テスト: 更新の内容と、失敗しても投げずに記録することを `apiKeyUsage.test.ts` で確かめる

## タスク 2: 回数制限のトランザクションに含める

- `writeRateLimit.ts` の `consumeWriteQuota(db, keyHash, nowMs, lastUsedAt)`: 通すときに `{ ...decision.next, lastUsedAt }` を書く。上限を超えたとき（429）と文書が無いとき（401）は、今と同じく何も書かずに投げる
- `firestoreDeps.ts` の `consumeWriteQuota` に `serverTimestamp()` を渡し、`writeRateLimit.test.ts` の呼び出しと「2 つの欄だけ」の期待を合わせる
- テスト: 1 回の更新に 3 つの欄が入る。429 と 401 で何も書かない今のテストは残す

## タスク 3: ハンドラの順番

- `__tests__/fakeFirestore.ts`: トランザクションの外の `get`・`update`・`getAll` も記録し、操作ごとに遅れ・停止・失敗（トランザクションの外の `update` を失敗させる指定）を入れられるようにする（キーの文書の更新の回数と、計測に使う）。`agentApi.test.ts` の「`fake.reads` が空」の期待は、「読み取りはキーの文書だけで `users/u1` は読まず、`writes` は空」に変える
- `handlerDeps.ts`: `recordKeyUse: (keyHash: string) => Promise<void>` を足し、`firestoreDeps.ts` でつなぐ。省略可能にはしない（つなぎ忘れを型検査で見つける）
- `apiKeyLookup.ts`: `lastUsedAt` の更新と、そのための 2 つのオプション（`serverTimestamp`・`onLastUsedUpdateError`）を無くす。`apiKeyLookup.test.ts` の更新の確認は消し、解決では何も書かないことを確かめる
- `handler.ts`: 認証の後、経路と権限の確認と、一覧以外の `consumeWriteQuota` までを 1 つの関数にまとめ、失敗したら `recordKeyUse` を待ってから投げ直す（401 のときは更新しない）。一覧なら `recordKeyUse` を始めてから `executeOperation` を実行し、成功しても失敗しても（データを読む前の 400 も含む）`recordKeyUse` を待つ。`toStringQuery` と `deps.now()` の評価も `try` の中に入れ、`finally` で待つ
- 既存のテストを合わせる: `HandlerDeps` を組み立てている `endToEnd.test.ts`・`workoutEndToEnd.test.ts`・`executeOperation.test.ts`・`handler.test.ts` に `recordKeyUse` を足す。`firestoreDeps.test.ts` の `lastUsedAt` の期待は、`deps.recordKeyUse` のつなぎの確認に移す。`handler.test.ts` の競合（500）のテストに、`recordKeyUse` を 1 回呼ぶ確認を足す
- 失敗の応答は、`createFirestoreHandlerDeps` とつないだハンドラでも、更新が失敗したときに各状態コードが変わらないことを確かめる
- テスト（`keyUsageEndToEnd.test.ts`）: 設計の受け入れ条件 1〜5（一覧は、片方を止めたままもう片方が始まること、応答がまだ返らないこと、両方を終えると返ること。更新の失敗は、一覧の成功と 400・403・404・405・429 のそれぞれで応答が変わらないこと。同じ名前のクエリが重なった 400 でも、更新が終わるまで応答しないこと）

## タスク 4: 計測・検証・文書

- 計測: `.claude/dev-flow/measure-agent-api.mjs`（新規。git 管理外）。変更前（main）と変更後の関数を、操作ごとに遅れ（読み取り 20 ミリ秒、書き込み 40 ミリ秒、トランザクションは両方の合計）を入れた代役の Firestore で動かし、一覧と追加を各 20 回測って中央値で比べる。main は `git archive` で作業ツリーの外に取り出し、両方を別々の場所へ変換する（`firebase-functions/lib` は上書きしない）。アカウントの確認は、常に有効と答える代役に両方で差し替え、外部と通信しない。遅れを入れる代役は変更後の 1 つを両方に使う。`createFirestoreHandlerDeps` でつないだハンドラを通し、200 と 201 が返ることを確かめてから比べる。一覧は約 20 ミリ秒、追加は約 40 ミリ秒短くなる見込み。両方とも短くなければコミットせず、設計に戻る
- 文書: 設計にある 2 つ
- `npm run verify`、`firebase-functions` の型チェック、変更したファイルの prettier
