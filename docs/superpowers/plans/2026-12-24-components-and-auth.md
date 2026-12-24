# 共通コンポーネントと認証サービスの実装計画

[設計](../specs/2026-12-24-components-and-auth-design.md) の5項目を独立したコミットにする。変更前の関連テストは60スイート220件。

1. src/components/trainDelayHelpers.ts に色と記号の組を定義し、TrainDelayNotification で利用。14・15・29・30分の判定と複数路線の表示をテストする。
2. 同じディレクトリの ProgressBar.tsx は型とゼロ表示を共有。ProgressBar.initial で再描画後の最新値と破棄時のタイマー解除を確認する（L-108）。
3. SwipeableRoutineItem と swipeable 配下でタッチ・マウスの入力処理を useSwipePointerHandlers に集め、操作種別の型を共有。SwipeableRoutineItem.swipe で99px・100px、120pxの上限、200ms後の実行、ドラッグ終了と破棄時の購読解除を確認する（L-469）。
4. src/services/authService.ts でメール認証の接続先判定を集約。authService.firebase と local で SDK の呼び分け、例外の伝播、未設定時の動作を検証する。
5. src/services/localAuthService.ts でメール・テストユーザーの保存手順と購読・読込時の変換を共有。authService.local で同じメールの UID の区別、空文字、匿名、購読と解除、ログアウトを確認する（L-476）。

全体で npm run verify、Chromium E2E、依存循環検査、各コミットの関連テストを実行する。
