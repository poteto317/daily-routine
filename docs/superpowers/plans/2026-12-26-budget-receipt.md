# レシートからの支出登録 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal**　写真から購入日・支払合計・カテゴリを補い、確認後の 1 タップで 1 件を登録する。

**Architecture**　端末での写真処理と認証監視は運動記録と共用する。Firebase callable で入力と利用回数を検証して Claude に解析させ、家計簿への書き込みは確認フォームに限定する。

**Tech Stack**　Next.js、React、TypeScript、Firebase Functions、Anthropic SDK、Zod、Jest、Playwright。

**Spec**　[設計書](../specs/2026-12-26-budget-receipt-design.md)

## Global Constraints

画像は 20 MiB 以下、1 辺 16,384 px 以下、5,000 万画素以下、長辺 1568 px、送信時 2 MiB 以下の JPEG。カテゴリは先頭 100 件の名称を各 100 文字まで。非匿名認証と App Check 必須、JST で 1 人 1 日 20 回。写真とキーを保存・記録しない。他の Firebase 関数・ルールは公開対象にしない。

## Review Focus

原寸画像の過大な展開、同一 UID への再ログイン、金額と預り金の混同、分類の削除・改名、二重登録と記録失敗に注意する。各項目は以下の担当タスクで検証する。

### 1. 写真の共通処理

- [x] src/lib/photo/ のテストで過大寸法・未知形式は createImageBitmap の前に拒否することを指定し、npm test -- --runInBand photo で未実装の失敗を確認。
- [x] 画像の寸法取得に image-dimensions を追加し、必要な Jest 変換を設定する。src/features/workout-tracker/photo/ の変換・例外・認証監視を src/lib/photo/ と src/hooks/usePhotoAuth.ts に移す。preparePhoto(file: File, signal: AbortSignal): Promise<string> は JPEG の Base64 を返す。レシートと運動記録の両方で変換前に寸法を検査する。usePhotoAuth() は認証状態、UID、世代とその ref を返す。
- [x] 同じテスト、運動記録の写真テストを実行し、キャンセル、遅延、認証世代も確認する。

### 2. レシートの読み取り関数

- [x] firebase-functions/src/budgetReceipt/__tests__/ に認証、画像・カテゴリ境界、設定、上限、エラー秘匿、出力検証のテストを追加。npm test -- --runInBand budgetReceipt で失敗を確認。
- [x] firebase-functions/src/claude/ の共通クライアントで Anthropic 宛先を固定。workoutPhoto/ の日次消費処理と JPEG 検証を共用。budgetReceipt/scanBudgetReceipt.ts と readReceipt.ts を追加し、src/index.ts に scanBudgetReceipt を公開する。入力は {image: string, categories: string[]}、結果は {date: string | null, amount: number | null, categoryIndex: number} | null。候補なしは null、未分類は 0。日付・金額は検証し、合計が不明なら推測させない。Secret は trim 後に検証し、利用の記録は budgetReceiptUsage に分離する。
- [x] 上記テストと workoutPhoto、npm --prefix firebase-functions run build、生成 JS の読み込みを確認する。

### 3. 確認と保存

- [x] src/features/budget/receipt/__tests__/ と既存の budget テストに通信、修正、確認前未保存、重複操作、保存失敗、認証とカテゴリの変更、別月のケースを追加。送信前・応答後・保存前に Firebase UID と getCurrentUserId() を照合し、不一致と A→B→A で送信・反映・保存が行われないことを検証。複数枚、外貨、非レシートは null で撮り直しを案内し、categoryIndex が 0 のレシートは未分類で 1 件保存できることを確認。npm test -- --runInBand features/budget の失敗を確認。
- [x] receipt/scanReceipt.ts で端末検証と callable の入出力を分離する。receipt/BudgetReceipt.tsx で撮影・選択を受け付け、読み取り中は中止を可能にし、認証世代、送信時のカテゴリ配列と依頼単位の状態を保持する。receipt/ReceiptConfirmation.tsx で日付、整数円、全カテゴリを修正可能にし、保存前にも検証する。
- [x] storageData.ts と storageExpenses.ts で既存の保存結果を伝える。BudgetPage.tsx で手入力・編集開始と月変更時に破棄。useBudgetMonthState.ts、useBudgetPageState.ts、budgetPageStateResult.ts に登録後の onReceiptSaved(date: string): void を接続し月と一覧を更新。locales/ja.json と設定のプライバシー説明も更新する。
- [x] PC では receipt/ReceiptCamera.tsx に映像の開始・静止画の取り込み・終了を閉じ込める。src/lib/securityHeaders.ts で自サイトだけカメラを許可する。許可前の中止、拒否、非表示、離脱時に映像を残さないテストを追加し、仮想カメラでボタンからの撮影を確認する。
- [x] 同じテストを通し、狭い画面の撮影入力、キャンセル、月移動後の一覧反映をブラウザーでも確認する。

### 4. App Check の本番設定

- [x] src/lib/firebase-modules/__tests__/appCheck.test.ts で Enterprise 優先、v3 互換、設定なしを検証する。npm test -- --runInBand appCheck で失敗を確認してから src/lib/firebase-modules/appCheck.ts と .env.local.example を更新し、同じテストを通す。
- [x] 本番ドメインを確認し、reCAPTCHA Enterprise と Firebase App Check の対象 Web アプリを設定する。Vercel の production に NEXT_PUBLIC_FIREBASE_APPCHECK_ENTERPRISE_SITE_KEY を追加する。既存の認証・同期の強制設定は変更しない。

### 5. 公開前後の確認

- [x] docs/04-reference/features.md、docs/02-development/app-check.md と docs/03-testing/test-matrix.md を更新。npm run verify、Firebase のビルド、既存 E2E と依存循環検査を行う。
- [x] 開発フローのレビュー後に実装とそのテストを責務別にコミットし、1 PR でレビューする。
- [x] 認証に使える専用 Secret を確認する。架空のレシートで実 API を少数回検証し、Firebase は --only functions:scanBudgetReceipt と明示して公開、対象・状態と認証の拒否を確認する。App Check の本番設定は別途承認された範囲に限る。

### 6. 本番 Web の再読み込み後も写真を読み取れるようにする

- [x] `src/service-worker/__tests__/custom-sw.test.js` で Workbox の登録済みコールバックを実行する。自サイトの script と style はキャッシュ対象、外部の script と style は対象外、HTML は既存の NetworkFirst、API 通信は対象外であることを検査する。`npm test -- --runInBand custom-sw.test.js` で修正前の失敗を確認する（L-060、L-7825）。
- [x] `src/service-worker/custom-sw.js` で Workbox の `sameOrigin` により実行時のスクリプト・スタイルのキャッシュを自サイトに限定する。外部の reCAPTCHA をワーカーで再取得しない。CSP、オフライン用の事前キャッシュ、通知のスコープは維持する（L-490、L-8020）。
- [x] 同じテストを通し、本番ビルドで生成したワーカーと実際の CSP を使う。異なるポートのローカルサーバーからテスト用スクリプトを読み、初回とワーカーが制御する再読み込み 2 回とも実行されることを Chromium と WebKit で検証する。
- [x] `docs/02-development/app-check.md` に、本番の Web キーの許可 API と再読み込み後の確認を追記する。既存の参照元と API 制限、認証と同期の強制設定は維持する（L-462）。

### 7. 本番に配布するファイルでの検証

- [x] `firebase-functions/` の除外により、同ディレクトリの定数を参照する `src/features/bug-report/__tests__/rulesConsistency.test.ts` が Web ビルド時に型エラーになることを確認する。`.vercelignore` にこの整合性テストだけを追加し、Functions 本体を配布に含めずに Web の型検査を通す。ローカルの型検査と整合性テストは残す（L-7568）。
- [x] `npm run verify` と既存の E2E を通す。配布対象のファイルに絞った型検査に成功し、自サイトの HTML・スクリプト・スタイルがオフラインでも読み込めることを確認した。

### マージ後の本番確認（実施結果を PR に記録）

1. 最新 main のアーカイブを個別の手動除外なしで Vercel の本番向けビルドに渡し、準備完了後に本番へ反映する。
2. 有効な App Check トークンがないテスト環境で `/sw.js` が制御する状態にして再読み込みする。初回のトークンを再利用した結果を除外するため、対象 Web キーの `ExchangeRecaptchaEnterpriseToken` が再読み込み後に新たに HTTP 200 になったことを Cloud Monitoring で照合する。トークンが残る場合は期限切れ後に検証し、利用者の保存領域は消さない。
3. 公開先でテスト用アカウントを使い、家計簿の撮影と画像選択、月移動、手入力のキャンセル、ジャーナル、運動記録、同期履歴を確認する。既存の 2 回に加え、カテゴリが空であることを確かめた上で架空のレシート 1 枚だけで本番の読み取りを検証し、確認画面でキャンセルする。実際の支出は作成しない。
