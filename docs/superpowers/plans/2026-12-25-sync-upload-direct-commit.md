# アップロードを 1 回の JSON 要求で送る 実装プラン（#135）

設計: `docs/superpowers/specs/2026-12-25-sync-upload-direct-commit-design.md`

各 Task は、テストを先に書いて失敗を確認してから実装する。Task 1 と Task 2 は `signal` の型でつながるので、1 つの区切りにする。

気をつける知見: L-001（失敗を成功扱いにしない）、L-8030（待ち行列に残る書き込み）、L-482（イベントと保存の順序）、L-091（トランザクションは読み取りが先）、L-7880（全体が元に戻ることを失敗の経路で確かめる）、L-060（テストが本当に落ちること）。

## Task 1: 書き込み（`src/features/sync/sync/snapshotStore.ts`）

1. `saveUploadWithSnapshot(userId: string, syncData: SyncData, signal: AbortSignal): Promise<string>` を、`writeDirectly((transaction) => { ...set を 3 回... }, signal)` にする。書く内容と順番は変えない。渡し忘れを型で防ぐため、`signal` は必須にする
2. テスト（`__tests__/sync.upload.test.ts`）: 既存の「1 つのバッチで書く」を、`runTransaction` が 1 回・`maxAttempts: 1`・3 文書、`writeBatch` を呼ばない、に直す。`sync.syncLatest.test.ts` の `mockWriteBatch` の確認も `mockRunTransaction` に直す。確定に失敗したら 1 文書も残らないことを `snapshotRoundTrip.integration.test.ts`（`mockBeforeCommit` の拒否）で確かめる。中止済みの `signal` では失敗し、1 文書も書かれないことも確かめる

## Task 2: アップロードの失敗の文言（`src/features/sync/sync/upload.ts`）

1. `performUploadOperation(prepared, signal)` にして `signal` を渡す
2. `toUploadError(error: unknown): unknown` を足す。`code` が `deadline-exceeded` なら `texts.syncError.timeout`、`unavailable` か `auth/network-request-failed` なら `texts.syncError.uploadFailed` を文言に持つ `Error`、それ以外は元のまま返す。`recordSyncFailure` に渡す直前に使う
3. テスト: 3 つのコードの文言、それ以外のエラーの文言は変わらないこと、失敗のとき履歴の一覧を取得しないこと、`withTimeout` の `signal` がトランザクションまで届くこと（書き込みを組み立てる間に時間切れになると、1 文書も書かれない）

## Task 3: 購読に届いていないアップロード（新規 `src/features/sync/sync/pendingUploadEcho.ts`）

1. 関数は 3 つと、テスト用の初期化
   - `expectUploadEcho(userId: string, lastModified: number): void`
   - `acknowledgeUploadEcho(lastModified: number): void` 値が同じときだけ消す
   - `isUploadEchoMissing(userId: string, lastModified: number): boolean` 同じユーザーの控えがあり、値が違うとき `true`
   - `resetUploadEchoForTests(): void`
2. `upload.ts` は、`saveUploadWithSnapshot` を呼ぶ直前に `expectUploadEcho` を呼ぶ
3. `watchRemote.ts` の `onData` は、文書があるとき `acknowledgeUploadEcho(remoteLastModified)` を呼ぶ
4. `src/lib/firestoreDirectWrite.ts` に `readDirectly(ref: DocumentReference): Promise<DocumentSnapshot>` を足す。トランザクションで読むだけにする。試行回数は SDK の既定のまま（読むだけなので、やり直しても安全）
5. `download.ts` は、`getDocFromServer` の結果が `isUploadEchoMissing` なら `readDirectly` で読み直す。文書が無いときの `lastModified` は 0 として判定する。この判定は、文書の有無と `hasPendingWrites` の確認より前に行う。読み直しの失敗は `FirebaseError(texts.syncError.downloadFailed, "upload-not-visible")` にし、古い内容は使わない。読み直しの後にも `signal.throwIfAborted()` を通し、`getCurrentUserId()` が読み始めたユーザーと違えば同じ失敗にする
6. テストの代役を直す。`sync.test.utils.ts` と `snapshotRoundTrip.integration.test.ts` の `runTransaction` は `update` の戻り値を返し、`transaction.get` は `metadata`（`hasPendingWrites: false`）を補う。控えはテストの間に残るので、`setupSyncTestEnvironment` と結合テストの `beforeEach` で `resetUploadEchoForTests` を呼ぶ
7. テスト: 控えの単体、`readDirectly`、購読が古い内容を返すときに読み直して新しい内容が残ること、「文書なし」が返るときも同じこと、控えが無い・同じ値・別のユーザーでは読み直さないこと、購読に届いたら控えが消えること、読み直しの失敗で端末のデータを変えないこと、読み直しの間に時間切れになっても、ユーザーが切り替わっても変えないこと

## Task 4: 計測と文書

1. origin/main と作業ツリーの実際の `uploadToFirestore` を、Chromium と Firestore エミュレータで動かし、帯域を絞った中継を通して測る。条件は往復 100 ms / 上り 5 Mbps と、往復 300 ms / 上り 2 Mbps。データは約 120 KB で、日本語が多いものと英数字だけのもの。各 3 回以上の中央値。上りのバイト数も記録する。どれかの条件で短くなっていないとき、日本語のデータの送信量が半分を超えるとき、英数字のデータの送信量が減っていないときは、コミットしない
2. `docs/02-development/architecture.md` の通信の時間切れの表と説明、同期の流れの図を更新する

## 仕上げ

`npm run verify` に含まれる検証と、変更ファイルの prettier。
