# 「メニューの並び順」の非表示項目の除外 実装プラン

設計: `docs/superpowers/specs/2026-12-23-menu-order-hide-invisible-design.md`

## Task 1: 純粋関数（テスト先行）

`src/features/settings/helpers/menuOrderVisibility.ts`（テスト: `src/features/settings/__tests__/menuOrderVisibility.test.ts`）

- `isFeatureMenuHidden(menuId: string, visibleFeatures: VisibleFeaturesState): boolean`
- `reorderVisibleIds(allIds: string[], visibleIds: string[], from: number, to: number): string[] | null`
  `from`・`to` は `visibleIds` の添字。範囲外・同じ場合は `null`。非表示の ID の位置は変えない。

## Task 2: 画面（テスト先行）

- `MenuOrderSection.tsx`: props に `visibleFeatures: VisibleFeaturesState` を追加。表示中の項目だけを描画し、並び替えは `reorderVisibleIds` の結果を保存する。リセットは全項目のまま。
- `SettingsPage.tsx`: `state.visibleFeatures` を渡す。
- 既存の `MenuOrderSection.test.tsx`（と stories があれば）に props を足し、OFF の機能・非表示の Todoリスト・Todoリスト機能 OFF が出ないこと、並び替えで非表示の位置が保たれること、リセットが全項目を書くことを追加する。

## Task 3: 検証

`npm run lint` / `npm run typecheck` / `npm test` / `npm run tailwind:scan` / `npm run build` / 変更ファイルの `prettier --check`
