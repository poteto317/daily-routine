# 運動記録の BETA ラベルを外す（#116）

## 目的

ハンバーガーメニューの「運動記録」に付く BETA のラベルを外す。

## 変更

- `src/config/locales/ja.json` のメニュー項目 `workout-tracker` から `badge` を削除する。バッジは `badge` がある場合だけ描画される（`src/layouts/header-menu/HeaderMenuItemButton.tsx`）ので、表示側は変えない
- ラベルに合わせて文書も直す
  - `docs/04-reference/features.md`: 目次の項目とリンク先、見出しの「(BETA)」、「ステータス: BETA版」の行は「ステータス: 正式機能」にする
  - `docs/04-reference/README.md`: 一覧の「（BETA）」

## 変えないもの

- 他の機能の BETA ラベル
- バッジの仕組み

## 受け入れ条件

1. メニューの「運動記録」にバッジが表示されない
2. 他の項目のバッジは変わらない
