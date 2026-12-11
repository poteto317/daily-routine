# 設計: syncRoutines 入力の件数・文字数上限

かんばん: [#53](https://scrum-board-ajs5phscdq-an.a.run.app/items/53?project=8)  
切り出し: [#81](https://scrum-board-ajs5phscdq-an.a.run.app/items/81?project=8) トークンごとの保存件数、[#82](https://scrum-board-ajs5phscdq-an.a.run.app/items/82?project=8) 古い購読の定期削除

## 背景

`syncRequest.routines` は件数上限がなく、`title` に長さ上限がない。認証済みなら大量・巨大な本文で購読ドキュメントを肥大化できる。

## 決めたこと（推奨案を採用）

1. **上限の置き場所**: `firebase-functions/src/sync-helpers/request.ts` の sync 専用スキーマだけに上限を足す。共有の `notificationRoutine`（`notification-schema.ts`）は **変えない**（保存済み登録の抽出など他経路を壊さない）。
2. **routines 最大件数**: `100`（定数 `MAX_SYNC_ROUTINES`）。超過は zod 失敗 → 既存どおり 400。
3. **title 最大長**: sync 専用で UTF-16 の `value.length <= 200`（Zod 4 の `.max` はコードポイントのため `refine`）。id の max 100 より広く、通知表示用。
4. **daysOfWeek**: 要素は現行どおり 0–7。配列長は `.max(8)`（0–7 の 8 値を各 1 回まで入れられる。要素のユニーク制約は付けない。長さ 8 以下で重複を含む配列は成功のまま。全曜日＋重複は 9 件になり拒否される）。
5. **やらないこと**: トークンごとの購読件数上限（#81）、古い購読の定期削除（#82）、匿名の endpoint 拒否（今回起票しない・本カード外）。

## 要件

| ID | 要件 |
| --- | --- |
| R1 | `routines` の各要素は正常な routine（他上限未満）。`length === 100` は成功、`101` は件数だけが原因で parse 失敗（400） |
| R2 | `title.length === 200` は成功、`201` は失敗。他フィールドは各上限の未満（routines は 1 件、daysOfWeek は短い配列）に固定 |
| R3 | `daysOfWeek.length === 8`（0–7 各 1 回）は成功、`9`（全曜日＋重複）は失敗。長さ 8 以下で重複を含む配列（例: `[0,0]`）は成功。他フィールドは各上限の未満 |
| R4 | 各上限を外す／1 ずらす変異で、対応する境界テストだけが落ちる |
| R5 | 共有 `notificationRoutine` は変更なし。共有スキーマ単体は `title` 201 と、要素が 0–7 の `daysOfWeek` 長さ 9 を成功のまま受け入れる（共有側に `.max` を足す変異だけが落ちる） |
| R6 | #81 / #82 起票済み。匿名拒否は本カード外 |

## 完了条件

上限を超える入力が 400 で拒否されること。ちょうど上限は受け付けること。

## 知見

- L-187: ちょうど max 成功・max+1 失敗、かつその上限だけが落とす変異。境界テストは他上限を同時に満杯にしない
