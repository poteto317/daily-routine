# 設計: カテゴリ名の正規化を共通モジュールへまとめる

カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/73?project=8

## 目的

`todo-lists` と `budget` が同じ `normalizeCategoryName` を複製している。片方だけ直すと入力判定がずれる。正規化の実装を機能の外の 1 か所へ移し、両機能がそれを import する。

## 現状

- `src/features/todo-lists/todoCategoryNameNormalization.ts`
- `src/features/budget/budgetCategoryNameNormalization.ts`

内容は同一。`name.trim()` し、空なら `null`、それ以外は trim 後の文字列。
単体テストも同じ契約を各機能に持つ。呼び出しは各機能内のフォーム・mutation・persist。`index.ts` からの再 export は無い。

## 決めたこと

- 置き場は `src/lib/normalizeCategoryName.ts`。`src/lib/text/` は無い。既存の `src/lib/isImeComposingKeyDown.ts` と同じ平坦な配置にする。
- 関数名と契約は変えない。trim 以外の正規化（NFKC、小文字化）は足さない。L-836 の「正規化で長さが伸びる」対象ではない。
- 呼び出し側は `@/lib/normalizeCategoryName` を直接 import する。旧ファイルの再 export は残さない。
- 旧 2 ファイルは削除する。
- テストは `src/lib/__tests__/normalizeCategoryName.test.ts` に 1 本化する。既存の「前後空白」「空・空白のみは null」を移す。挙動は変えない。
- 公開 API の新規追加はしない。機能の `index.ts` は触らない。

## 受け入れ条件

1. `normalizeCategoryName` の実装がリポジトリに 1 つだけある。
2. todo-lists と budget の既存呼び出しが `@/lib/normalizeCategoryName` を import する。
3. 旧 2 ファイルと旧 2 テストが無い。
4. 前後空白の除去と、空・空白のみで `null` の契約がテストで固定されている。
5. 表示と保存の判定は現状と同じ。

## やらないこと

- 正規化規則の変更
- カテゴリ以外の名前正規化の巻き取り
- 重複判定や長さ上限の追加

## 知見

L-836 は今回の trim だけでは長さが伸びないので、上限検査は足さない。優先度 A のチェックリストのうち、正規化で保存値が伸びる項目以外は今回の移動に直接は当たらない。切り出し後は旧パスの import が残っていないことを grep で確かめる。
