# 機能の表示設定の並び替え 実装プラン

設計: `docs/superpowers/specs/2026-12-23-feature-visibility-reorder-design.md`

## Task 1: 並び順の純粋関数（テスト先行）

`src/features/settings/helpers/featureVisibilityOrder.ts`（テスト: `src/features/settings/__tests__/featureVisibilityOrder.test.ts`）

- `getFullMenuOrder(menuOrder: string[], todoListMenuIds: string[]): string[]`
  `todoListMenuIds` が空なら `["todo-lists"]` を代わりに使う。`buildMenuOrderNaturalIds` の結果に、`menuOrder` にだけある ID（`todo-lists` を除く）を足して `sortByMenuOrder` で並べる。
  0 件で `menuOrder` に `todo-lists` が無い場合は、並べた後に、自然順で直前の項目の後ろへ `todo-lists` を移す（末尾に回さない）。このケースのテストも書く。
- `getFeatureMenuIds(key: keyof VisibleFeaturesState, fullOrder: string[], todoListMenuIds: string[]): string[]`
  その行が表すメニュー ID を `fullOrder` の順で返す。対象外の 3 キーは空配列。`todoLists` は Todoリストが 0 件なら `todo-lists`。
- `splitFeatureItems(items, fullOrder, todoListMenuIds): { sortable, fixed }`
  `sortable` は最初の ID の位置順、`fixed` は ID が無い項目を定義順。
- `moveFeature(fullOrder: string[], activeIds: string[], overIds: string[], todoListMenuIds: string[]): string[] | null`
  移動元・移動先が空、または同じ行なら `null`。それ以外は、引数 `todoListMenuIds` を第 4 引数に受け、全 Todoリストを最初の位置へ寄せてから、行のブロック全体の前後に入れる。

キーと ID の対応は `src/hooks/staticHeaderMenuItems.ts` の `FEATURE_KEY_MAP` を export して使う。

テスト: 初期順（`menuConfig` のメニュー順。固定の項目だけ定義順）、`menuOrder` の反映、上下の移動、表示設定に行が無い ID の相対順の維持、未知の ID の保持、0 件のとき保存に `todo-lists` が残り後で作ったリストがその位置に出ること、Todoリストが複数（離れた位置を含む。Todoリストの行を相手にした下への移動、他の行同士の移動の両方）と 0 件、移動できない入力。

## Task 2: 画面への組み込み（テスト先行）

- `FeatureVisibilityItem.tsx` を新規作成: `useSortable` の行（ハンドル・アイコン・名前・`ToggleSwitch`）。固定の行はハンドルなし。固定の行は `useSortable` を呼ばず（ドロップ先にしない）、並び替えできる行とは別のグリッドに置く（移動制限の枠に含めない）。
- `FeatureVisibilitySection.tsx`: props に `menuOrder: string[]` と `setMenuOrderAction: (order: string[]) => void` を追加。`DndContext` + `SortableContext`（`rectSortingStrategy`）。センサーは `useTodoDndSensors`、`collisionDetection` は `closestCenter`。`modifiers` は `restrictToSortableListBounds`（`@/features/todo-lists/restrictToSortableListBounds`）。`onDragEnd` で `moveFeature` の結果が `null` でなければ保存する。
- `SettingsPage.tsx`: `state.menuOrder` と `state.setMenuOrder` を渡す。
- `locales/ja.json`: `featureVisibility.description` に「⠿ をドラッグして並び替えると、ハンバーガーメニューの順番にも反映されます。」を足し、ハンドルの名前の文言 `reorderLabelSuffix: "を並び替え"` を足す。
- 既存の `FeatureVisibilitySection.test.tsx` と stories に新しい props を渡す。テストに、`menuOrder` 順の表示、固定の行にハンドルが無いこと、`onDragEnd` での保存（`DndContext` をモック）、対象外・`over` なしで保存しないことを足す。

## Task 3: 検証

`npm run lint` / `npm run typecheck` / `npm test` / `npm run tailwind:scan` / `npm run build` / 変更ファイルの `prettier --check`

実ブラウザでの手動確認: 2 列と 1 列の両方で上端・下端へドラッグし、スクロールが続かず先頭・末尾に置けること。並び替えがハンバーガーメニューと「メニューの並び順」の節に反映され、再読込後も保たれること。
