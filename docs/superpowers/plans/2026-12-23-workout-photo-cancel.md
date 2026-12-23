# 運動写真の判定の中止 実装プラン（#126）

設計: `docs/superpowers/specs/2026-12-23-workout-photo-cancel-design.md`

各タスクは、失敗するテストを先に書いて進める。コミットは最後にまとめて行う。#125 のマージの後に、main から枝を切って始める（タスク 1 が #125 の `WeatherRefreshBanner` を使う）。

## タスク 1: フォーカスを移す共通の hook

- `src/hooks/useFocusFallbackOnRemove.ts`（新規）: `useFocusFallbackOnRemove(ref, fallbackRef)`。`useLayoutEffect` の後始末で、消える要素の中にフォーカスがあれば `fallbackRef` へ移す。`WeatherRefreshBanner` の処理を移し、`src/hooks/__tests__/useFocusFallbackOnRemove.test.tsx`（中にフォーカスがあれば移す、外にあれば動かさない）を先に書き、天気側の既存のテストがそのまま通ることを確かめる

## タスク 2: 通信と画像の処理の中止

- `photo/identifyWorkoutExerciseApi.ts`: `requestWorkoutExerciseIds(image, exercises, signal)`。`httpsCallable` の `signal` に渡す
- `photo/prepareWorkoutPhoto.ts`: `prepareWorkoutPhoto(file, signal)`。読み込みの後に中止済みなら、`bitmap` を閉じて `UnreadablePhotoError` ではなく中止のエラー（`signal.reason`）を投げる（今の `catch` はすべて `UnreadablePhotoError` に替えるので、中止済みかを先に見る）
- テスト: `signal` が渡る、中止済みなら描画しない、`bitmap` を閉じる。`identifyWorkoutExerciseApi.test.ts` の、設定が `timeout` だけという検証を直す。`signal` は必須の引数にし、このファイルと `prepareWorkoutPhoto.test.ts` の既存の呼び出しに渡す

## タスク 3: 判定の状態と表示

- `photo/useWorkoutPhotoIdentification.ts`
  - 要求の控えに `AbortController` を持たせる。`identify` の最後の `finally` で、自分の `AbortController` だけを理由を問わず中止する（終わった通信には影響しない）。要求の控えを外すのは、今の通り、まだ自分の要求のときだけにする
  - `cancel()`: 要求の控えを外してから中止し、表示を `{ type: "cancelled" }` にする。実行中でなければ何もしない
  - アンマウントと、ログインの変更（`generation` が変わったとき）で、実行中の要求を中止する
- `page/components/WorkoutPhotoIdentify.tsx`: `role="status"` を最低の高さを決めた行に入れ、判定中だけ、その右端に「中止」を出す。`role="group"` に `tabIndex={-1}` と ref。`role="status"` に中止の文言
- 「中止」は小さな部品 `WorkoutPhotoCancelButton` にして、共通の hook を使う
- `locales/ja.json`: `photo.cancel`、`photo.cancelled`
- 移した先の枠を消すクラス（`outline-none` など）は付けない
- テスト: 判定中だけ出る、文言。フォーカスは、中止・成功・失敗・ログインの変更で欄へ移り、ほかの場所にあるときは動かさない
- テスト
  - `WorkoutPhotoIdentify.test.tsx`: 中止で入力がすぐ使える、遅れて届いた成功と失敗を捨てる、画像の処理中の中止で送らない、中止の直後に送り直した要求の表示と二重送信の防止が、前の要求の後始末で変わらない、ログインの変更・アンマウント・時間切れ（`functions/deadline-exceeded`）で渡した `signal` が中止される、StrictMode。引数が増えるので、既存の `toHaveBeenCalledWith` を直す
  - `WorkoutTrackerPagePhoto.test.tsx`: 種目を手で選ぶ・ラベルを替える・記録を追加する、の 3 つで `signal` が中止される

## タスク 4: 文書・計測・検証

- `docs/04-reference/features.md` の写真からの種目判定、`docs/02-development/architecture.md` の共通の hook の一覧、`docs/03-testing/test-matrix.md` の 22-15「写真からの種目判定と中止」。画面の確認表（`src/features/test-matrix`）には運動記録の分類が元から無いので、足さない
- 計測（Chromium、変更前の main と変更後のビルド。App Check のサイトキーを入れてビルドし、ログインとトークンは偽の応答にする）
  - 応答しない偽の関数へ送り、サーバーが要求を受け取ってから中止する。判定を始めてから、撮影と画像の選択が使えるまでを前後で比べる。合格は、中止を押してから 1 秒以内
  - 中止・種目を手で選ぶ・ラベルを替える・記録を追加する・画面を離れる・時間切れ（70 秒待つ）のそれぞれで、サーバー側で接続が閉じた時刻を記録する。ログインの変更は jest だけで確かめる
  - 判定の前・中・後で、「中止」のある行の位置と高さが同じで、候補のボタンと重ならないことを測る
- `npm run verify` と、変更したファイルの prettier
