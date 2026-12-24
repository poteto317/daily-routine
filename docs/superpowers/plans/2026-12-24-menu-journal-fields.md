# メニューと日記入力欄の検証計画

[設計](../specs/2026-12-24-menu-journal-fields-design.md) に沿い、変更と対応テストを以下の単位でコミットする。文書は別コミットとする。

1. `dynamicTodoMenuItems.ts` の表示項目生成を `MenuOrderSection.tsx` でも使う。ID・表示名・アイコン、選択時の動作と非表示リストの扱いを確認する。
2. `staticHeaderMenuItems.ts` にあるID判定を `menuOrderVisibility.ts` でも使う。継承プロパティ、未定義項目、機能OFF、管理者の扱いを確認する。
3. `MenuOrderSection.tsx` のドラッグ元をrefに移す。別一覧へのドロップと再マウントで旧実装の問題を再現し、変更後に同じ一覧内だけで移動できることと、終了・ドロップで解除されることを確認する。リセット時は非表示のTodoを含む初期順を配列で照合する。
4. `featureVisibilityOrder.ts` で行とIDの対応を作り、`FeatureVisibilitySection.tsx` のドロップ処理で再利用する。再描画後の順序、固定・未知の行、Todoが0件と複数件の移動を確認する。
5. `JournalEntryFields.tsx` を作り、`JournalTodayCard.tsx` と `JournalEditCard.tsx` に組み込む。ラベルからの入力、ID、日付の範囲、配色、見出しとボタンの動作を確認する。

変更前の対象8スイート106件が成功。各コミットでこの8スイートを実行する。最後に `npm run verify` と `CI=1 npm run test:e2e` を実行する。メニュー遷移と設定の保存は既存のChromiumテスト、個別のドラッグ・入力はJestで確認する。
