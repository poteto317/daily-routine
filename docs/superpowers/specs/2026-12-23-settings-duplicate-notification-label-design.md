# 設定画面「デフォルト通知時間」の重複ラベル削除 設計

チケット: スクラムかんばん #109（project=8）
受け入れ条件: 設定画面の「デフォルト通知時間」の記載が 2 つあるため、片方を削除する。

## 原因

`DefaultAndPomodoroSection` が Beta バッジと並べて `<label>` を描画し、その直下の `NumberInputField` も同じ `DEFAULT_NOTIFICATION_FIELD.label` を描画している。前者は入力欄と紐付いていない。

## 決めたこと

- 外側の `<label>` とそのラッパー `<div>` を削除し、入力欄に紐付いた `NumberInputField` のラベルを残す。
- Beta バッジは残す。`NumberInputField` に任意の `labelAdornment?: ReactNode` を追加し、`LabeledField` の `labelAdornment` にそのまま渡す（バッジはアクセシブル名に含まれない）。
- バッジがあるときは、ラベル側の下余白 `mb-2` を付けない（`LabeledField` が横並びの行に `mb-1` を付けるため、付けるとバッジと縦位置がずれる）。
- 他の項目の見た目は変えない。

## 範囲外

`locales/ja.json` と `helpers/defaultAndPomodoro.ts` の文言の二重管理は、画面の表示に影響しないため扱わない。
