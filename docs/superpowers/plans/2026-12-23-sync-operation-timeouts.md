# 履歴の操作・API キー・不具合報告の時間切れ 実装プラン（#124）

設計: `docs/superpowers/specs/2026-12-23-sync-operation-timeouts-design.md`

各タスクは、失敗するテストを先に書き、実装し、関係するテストを通す。コミットは最後にまとめて行う。

## タスク 1: 共通の時間切れ

- `src/features/sync/sync/withSyncTimeout.ts` を `src/lib/withTimeout.ts` に、テストを `src/lib/__tests__/withTimeout.test.ts` に移す
- 形: `withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>, timeoutMs: number, message: string): Promise<T>`、`class TimeoutError extends Error`。時間切れでは 1 つの `TimeoutError` を作り、`controller.abort(error)` してから reject する
- 同じファイルに `OPERATION_TIMEOUT_MS = 30_000` を置く。同期の `SYNC_TIMEOUT_MS` はこの値を使う
- テスト: 時間内の成功と失敗、時間切れの型と文言、時間切れの後の `signal.throwIfAborted()` が同じエラーを投げること、時間内なら中止されないこと
- `upload.ts`・`download.ts` の呼び出しを新しい名前にする

## タスク 2: サーバーへ直接書く共通関数

- `src/lib/firestoreDirectWrite.ts` に `writeDirectly(update: (transaction: Transaction) => Promise<void> | void, signal?: AbortSignal): Promise<void>` を置く。`runTransaction(getFirestoreInstance(), async (t) => update(t), { maxAttempts: 1 })` を呼び、`update` の後（commit の前）に `signal?.throwIfAborted()` を呼ぶ。待ち行列に入れない理由をコメントに書く
- `isPermissionDenied(error: unknown): boolean` も同じファイルに置く
- テスト: 試行回数の指定、`update` の間に中止されたら確定しないこと、エラーの判定

## タスク 3: 履歴とダウンロード

- `snapshotStore.ts`: 一覧は `getDocsFromServer` を使い、`metadata.hasPendingWrites` の文書を除く。`readSnapshot` は `getDocFromServer`。`saveLatestSyncData`・`deleteLatestSyncData` を無くし、`deleteSnapshotAndPromoteNext(userId, target: SyncSnapshotMeta, next: SyncSnapshot | null, signal)` を足す。トランザクションで `users/{uid}` を読み、`extractTimestamp(lastModified) === target.uploadedAt` のときだけ差し替えか削除をし、履歴の本文と親を消す。整理で使う `deleteSnapshot` は残す
- `snapshots.ts`: 3 つの操作が `signal` を受け取り、各通信の後に `throwIfAborted()` を呼ぶ。一覧で先頭の履歴を消すときだけ、次の履歴を読む。次が一覧にあるのに本文が読めなければ失敗にし、`next` が null なのは一覧に次が無いときだけにする。先頭でない履歴は `users/{uid}` を読まない `deleteSnapshotDirectly` で消す
- `snapshotTaskStatus.ts`: `withTimeout` で包み、時間切れのコードを `sync-timeout` にする
- `download.ts`: `getDocFromServer` にし、`getSignedInUser` の後と読み取りの後に `throwIfAborted()` を呼ぶ
- `useSyncSnapshotLoadAction.ts`・`useSyncSnapshotActionHandlers.ts`: `isSnapshotTaskTimeout(error)`（`snapshotTaskStatus.ts`、`sync.ts` から公開）なら `texts.snapshotManager.timeout` を出す
- テスト: 時間切れで状態が戻る、遅れて届いた適用とダウンロードで端末が変わらない（ユーザーの設定・移行も含む）、時間切れの後にトランザクションが始まらない、トランザクションの中の読み取り中に時間切れになったら確定しない、フックの文言、`lastModified` が違えば `users/{uid}` に触らない、次が無ければ消す、本文が読めなければ何も変えない、未送信の履歴を除く
- 結合テストの代役に `getDocFromServer`・`getDocsFromServer`・`runTransaction` を足す。トランザクションは、書き込みをためて最後にまとめて反映し、例外なら何も反映せず、書いた後の読み取りを拒否し、読んだ文書が確定までに変わっていたら `aborted` で失敗する。`getDoc`・`getDocs` は置かず、サーバーから読まない実装に戻ると失敗するようにする
- `sync.test.utils.ts` の代役は、書いた後の読み取りの拒否だけを同じにし、書いた内容を `setDoc`・`deleteDoc` の呼び出しで確かめられるようにする。まとめての反映と競合は結合テストで確かめる

## タスク 4: API キー

- `apiKeyRepository.ts`: 一覧は `getDocsFromServer`、書き込みは `writeDirectly`
- `apiKeyService.ts`: `issueApiKey`・`revokeApiKeys`・`hasApiKey` を `withTimeout` で包む。書き込みを始めたかを覚え、一覧の後に `throwIfAborted()` を呼ぶ。書き込みに失敗したら一覧で確かめる。結果不明なら `ApiKeyOutcomeUnknownError` を投げる。30 秒の時間切れも、書き込みを始めた後なら同じエラーにする
- `useApiKeyCommands.ts`: 結果不明なら `setIssued(null)` と `texts.errors.unknown`
- テスト: 応答だけ失われた発行と失効が成功になる、`permission-denied` は失敗、確認も失敗したら結果不明、書き込み前の時間切れは失敗で、後から一覧が届いても書き込まない、30 秒で終わること、結果不明で以前のキーが消える

## タスク 5: 不具合報告

- `src/features/bug-report/reportIdForRetry.ts`: `createReportIdForRetry(createId)` が `{ get(uid, input), clear() }` を返す。uid と内容が同じなら前の ID、違えば `createId()` の新しい ID
- `saveTextReport.ts`（画像なしの保存。`api.ts` から呼ぶ）: `submitBugReport(input, images, reportId?)` ではなく、モジュールに 1 つ持つ `reportIdForRetry` を使い、画像なしの送信を `writeDirectly` と `withTimeout` で行う。失敗したら `getDocFromServer` で確かめる。`clear()` は `withTimeout` が成功で返った後にだけ呼ぶ
- `useBugReportForm.ts`: `isReportUnconfirmed(error)`（`isReportUnconfirmed.ts`。`TimeoutError`・`unavailable`・`deadline-exceeded`）のとき `texts.status.submitUnconfirmed`
- テスト: 送り直しで同じ ID、内容・ユーザーの変更と成功の後は別の ID、拒否された後に文書があれば成功、読めなければ元のエラー、時間切れの後に確認が成功しても送り直しは同じ ID、30 秒で終わること、文言、入力が残る

## タスク 6: 文書

- `docs/02-development/architecture.md`（ダウンロードの図、`src/lib/` の時間切れ、同期スナップショットの表）、`docs/04-reference/features.md`（同期・API キー・同期履歴管理）、`docs/03-testing/README.md`（結合テストと失敗経路の表）、`docs/03-testing/test-matrix.md` とアプリ内の表 `group-14-15.ts`（15-2）、`docs/01-getting-started/SYNC_SETUP.md`（同期中のままになる）

## タスク 7: 計測と検証

- 変更前（main の 81379de7）と変更後のコードを、本物の Firestore SDK と一緒に Chromium で動かし、接続を受けて応答しないサーバーと、つながらないポートにつなぐ。履歴の一覧・削除、ダウンロード、キーの発行・失効、報告が終わるまでの時間と結果を測る（上限 60 秒、各 1 回。待ち時間は SDK の固定の時間切れで決まる）
- 合格の条件: 変更前に 60 秒で戻らない、または届いていないのに成功と表示する操作が、変更後はすべて 30 秒以内に失敗になる。満たさなければコミットしない
- Java が無く Firestore エミュレーターを動かせないので、ルールの下での動作（トランザクションの許可、消えたハッシュを含む失効や同じ ID への再送の拒否）は確かめられない。ルールの評価は書き込みの方法によらないことを根拠とし、未確認であることを PR に書く
- `npm run verify` と、変更したファイルの prettier
