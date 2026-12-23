# 写真から種目を判定する 実装プラン（#114）

設計: `docs/superpowers/specs/2026-12-23-workout-machine-photo-design.md`

各タスクは、失敗するテストを書く → 失敗を確認する → 実装する → 通ることを確認する、の順に進める。
Functions のテストは `firebase-functions/src/**/__tests__/` に置き、ルートの `npm test` で実行される（実行されることを最初に確認する）。型は `npm run typecheck:functions`。事前にルートの `npm ci` と `npm ci --prefix firebase-functions`。Functions のテストは先頭に `/** @jest-environment node */` を付ける。

## Task 1: 入力の検証（Functions）

`firebase-functions/src/workoutPhoto/validateIdentifyRequest.ts`

```ts
export type IdentifyRequest = { image: string; exercises: { id: string; name: string }[] };
export const validateIdentifyRequest = (input: unknown): IdentifyRequest; // 不正は HttpsError("invalid-argument")
```

- `image`: base64。復号して 2MB 以下、`sniffImageMediaType` が `image/jpeg`、再エンコードが一致
- `exercises`: 1〜200 件、`id` と `name` は 1〜200 文字

テスト: 正常、各上限の境界、JPEG でない、base64 でない、空の種目。

## Task 2: 回数の消費（Functions）

`firebase-functions/src/workoutPhoto/consumeIdentifyQuota.ts`

```ts
export const IDENTIFY_DAILY_LIMIT = 20;
export const consumeIdentifyQuota = (db: Firestore, uid: string, nowMs: number): Promise<void>;
```

- ドキュメント `workoutPhotoUsage/{sha256(uid)}`、`{ date, count }`、`date` は JST
- トランザクション。20 回に達していれば書かずに `HttpsError("resource-exhausted")`
- 日付が違う・値が不正なら 1 から数え直す

テスト: 初回、20 回目は通り 21 回目は拒否、JST の日付の境目、別の利用者は別の文書。

## Task 3: Claude の呼び出し（Functions）

`firebase-functions/src/workoutPhoto/identifyWithClaude.ts`

```ts
export const identifyWithClaude = (request: IdentifyRequest, send: IdentifySender): Promise<string[]>;
export const createClaudeIdentifySender = (apiKey: string): IdentifySender;
```

- `client.beta.messages.create`、構造化出力は `@anthropic-ai/sdk/helpers/beta/zod` の `betaZodOutputFormat`、モデル `claude-opus-5-6`、`betas: ["server-side-fallback-2026-07-01"]`、`fallbacks: "default"`、`max_tokens: 8000`、`output_config: { effort: "low", format }`（`{ indexes: number[] }`）
- `timeout: 45_000`、`maxRetries: 0`、`signal: AbortSignal.timeout(45_000)`
- 種目名は 1 始まりの番号つきの一覧にする
- `stop_reason !== "end_turn"`、text なし、解析できない場合はエラー（分類名を持つ）
- 範囲外・重複の番号を除き、順序を保って最大 5 件の id を返す

テスト: リクエストの内容、番号から id への変換、除外、上限 5、各失敗の分類。

## Task 4: callable（Functions）

`firebase-functions/src/workoutPhoto/identifyWorkoutExercise.ts`、`src/index.ts` から export。

```ts
export const handleIdentify = (request, deps): Promise<{ exerciseIds: string[] }>;
export const identifyWorkoutExercise = (db: Firestore) => onCall({ region: "asia-northeast1", enforceAppCheck: true, timeoutSeconds: 60, memory: "512MiB", secrets: [anthropicApiKey] }, …);
```

- 順序: 認証（なし → `unauthenticated`、匿名 → `permission-denied`）→ 検証 → trim したキーが `isClaudeDisabledKey` なら `failed-precondition` → 回数の消費 → Claude
- Claude の失敗は `HttpsError("internal")`。ログは失敗の分類だけ
- `isClaudeDisabledKey` を SDK を読み込まない `claude/isClaudeDisabledKey.ts` に移す（API キーの定義と失敗の分類も `claude/` に置き、不具合報告と共有する）
- Claude SDK を含むモジュールは関数内で `await import("./identifyWithClaude.js")` する。テストは `jest.mock("../identifyWithClaude.js", …, { virtual: true })`
- `src/__tests__/firebaseBootstrap.test.ts` に factory のモックと公開名の確認を足す

テスト: 各拒否で回数を消費せず Claude を呼ばない、上限で Claude を呼ばない、正常、Claude が失敗しても消費した回数は戻らない、失敗時のログに画像・種目名・キーが無い、`onCall` をモックして `enforceAppCheck`・region・timeout・memory・secrets を確かめる。

## Task 5: クライアントの画像処理と呼び出し

`src/features/workout-tracker/photo/`

- `prepareWorkoutPhoto.ts`: `prepareWorkoutPhoto(file: File): Promise<string>`（JPEG の base64）。20MB 超・読み込み失敗・再エンコード後 2MB 超は `UnreadablePhotoError`。`createImageBitmap` と canvas、長辺 1568px 以下、品質 0.85、`bitmap.close()`
- `identifyWorkoutExerciseApi.ts`: `requestWorkoutExerciseIds(image, exercises): Promise<string[]>`。`httpsCallable(getFunctions(app, "asia-northeast1"), "identifyWorkoutExercise", { timeout: 70_000 })`。先頭 200 件、名前は 200 文字で切る

テスト: 縮小の寸法、各失敗、送る内容。jsdom に無い `createImageBitmap` と canvas の `getContext` / `toDataURL` はテスト内で差し替える（base64 は `toDataURL` から取る）。

## Task 6: 画面

- `photo/useWorkoutPhotoAuth.ts`: `onAuthStateChanged` を購読し、`"unavailable"`（Firebase 未設定）/ `"loading"` / `"signed-out"`（匿名を含む）/ `"signed-in"` と、変化のたびに増える世代（ref）を返す
- `photo/useWorkoutPhotoIdentification.ts`: 状態（idle / busy / 候補の id / 0 件 / 失敗の種類）。要求ごとの番号を ref で持ち、二重送信はロックで防ぐ。認証の世代が変わった・アンマウントした結果は捨て、認証が変わったら表示も消す。返った id は現在の `exercises`（ラベルで絞ったもの）と照合し、1 件ならセットする。`isAppCheckReady()` が偽なら送らない。世代と番号の確認は、画像の処理の後（送信前）と応答の後の両方で行う
- `page/components/WorkoutPhotoIdentify.tsx`: 2 つの file input（`capture="environment"` の有無）、選択のたびに `value = ""`、注記、状態の表示（`role="status"` / 失敗は `role="alert"`）、候補のボタン（表示と反映の時に現在の種目と照合）
- `useWorkoutRecordFormValuesState.ts`: `photoResetKey`（`setLabel`・`setExerciseId`・`resetValues` で増える）と、増やさずに id をセットする `applyIdentifiedExerciseId` を追加する。page state と `WorkoutTrackerPage` を通して `WorkoutRecordForm` に渡し、`<WorkoutPhotoIdentify key={photoResetKey} …>` とする（作り直すことで、古い要求・候補・表示をまとめて捨てる）
- 文言は `locales/ja.json` の `photo`

`page/workoutTrackerPageStateResult.ts` の型と戻り値、既存テスト（`workoutTrackerPageStateResult.test.ts`、`WorkoutRecordForm.test.tsx`、`WorkoutTrackerPage.test.tsx`）の props も更新する。

テスト（`WorkoutPhotoIdentify` とフックの単体）: 0 / 1 / 複数件、失敗の出し分け、片方の input だけ `capture="environment"` で両方から判定が始まる、注記の表示、Firebase 未設定で欄が出ない、未ログイン・匿名は案内の表示とボタンの無効化、候補の種目が無ければ無効、`isAppCheckReady()` が偽なら専用の文言を出して呼ばない、送るのは現在のラベルの種目だけ、「判定中…」の表示と無効化、画像の処理が終わる前の 2 回目の選択を無視、ログイン変化（A → B → A）とアンマウント後の応答を反映しない、ログイン変化の直後に再送でき、古い要求が後で完了・失敗しても新しい要求の「判定中」が残る、削除された種目の id を無視、同じファイルを選び直せる。

テスト（`WorkoutTrackerPage`、実際の state を使う。応答を保留したまま操作する）: ラベル切替・手で選択・記録追加の後の応答が反映されず、表示中の候補とメッセージが消える。

テスト（`useWorkoutRecordFormValuesState.test.tsx`）: `setLabel`・`setExerciseId`・`resetValues` で `photoResetKey` が増え、`applyIdentifiedExerciseId` では増えない。

## Task 7: 文書

- `docs/04-reference/features.md` の運動記録
- `src/features/settings/locales/ja.json` の `privacyNote.items` に写真と種目名の送信を足す
- `docs/02-development/app-check.md` の「不具合報告だけが失敗し」を直す
- `docs/02-development/bug-report-secrets-config.md` に、`ANTHROPIC_API_KEY` を写真の判定でも使うことと、デプロイ対象を足す

## 仕上げ

`npm test`、`npm run lint`、`npm run typecheck`、`npm run typecheck:functions`、`npm run build`、`npm run tailwind:scan`、変更ファイルの prettier。画面は一時的な Playwright の確認で見る（確認後に削除する）。見るのは、見本の Firebase 設定で起動し、欄が出て未ログインではボタンが無効になるところまで。判定結果の表示は単体テストで確かめる。

実 API と端末のカメラは自動テストで確かめられない。デプロイ後の利用者の確認項目として PR 本文に書く（判定の精度、`fallbacks` と構造化出力の受理、スマートフォンでカメラが開くこと、App Check）。
