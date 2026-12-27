# E2E テスト (`e2e/`)

Playwright を使用したブラウザ自動テストスイートです。

## 概要

実際のブラウザ（Chromium）を操作し、ユーザーの主要な利用シナリオ（ログイン、作成、編集、並び替え、データ永続化、エラーハンドリング等）がエンドツーエンドで正常に機能することを検証します。

## 実行方法

```bash
# ヘッドレスモードで全 E2E テストを実行（開発サーバーは自動起動されます）
npm run test:e2e

# UI モードで実行（テストステップの可視化、時間軸での DOM 状態確認、デバッグ）
npm run test:e2e:ui
```

### 前提条件と認証の仕組み

- Firebase 未設定の環境でも動作するよう、ローカル疑似認証（`NEXT_PUBLIC_ENABLE_LOCAL_AUTH=true`）に対応しています。
- 初回遷移時に localStorage をクリアするテストでは、`./fixtures` から `test` を読み込みます。ログインが必要な場合はテスト内で `loginAnonymously(page)` を呼び出します。

---

## テストスイート一覧

| ファイル                        | テスト内容                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `routine-creation.spec.ts`      | 匿名ログインからルーティン新規作成、バリデーション、一覧表示までのメインフロー                                |
| `todo-list.spec.ts`             | Todo リスト作成、アイテム追加（選んだ項目の下への追加を含む）、完了と進捗の更新、キーボード確定後のフォーカス |
| `settings-persistence.spec.ts`  | ポモドーロの集中時間を変更した後のリロードによる LocalStorage 永続化、OS がダークの端末でのライトへの切り替え |
| `settings-version.spec.ts`      | スマホ幅でのビルド ID の表示、公開版との照合、更新の案内を閉じた後の再確認                                    |
| `menu-navigation.spec.ts`       | ヘッダーのハンバーガーメニューからの各機能ページへの正常遷移                                                  |
| `budget-allowance.spec.ts`      | 家計簿における定期収入・固定費・変動費の項目作成、キーボード確定挙動                                          |
| `data-transfer.spec.ts`         | 設定画面での JSON バックアップエクスポートおよびインポート復元フロー                                          |
| `preset-edit-sort.spec.ts`      | ルーティンプリセットの編集画面におけるルーティンの時刻順並び替え動作                                          |
| `storage-write-failure.spec.ts` | LocalStorage 容量超過・書き込み失敗時のエラーバナー通知とフォーム入力の保持                                   |
| `shopping-list.spec.ts`         | 買い物リストの提案、購入の家計簿への登録と訂正、日付の切り替わり、保存と復元                                  |
| `home-fonts.spec.ts`            | ホームで等幅フォントを先読みせず、タイマーで読み込むこと                                                      |

---

## 共通ヘルパー

`e2e/helpers.ts` のヘルパー関数です：

- `loginAnonymously(page)`: 匿名ユーザーとしてのログイン処理
- `navigateViaMenu(page, label)`: ハンバーガーメニューを開いて指定ラベルのページへ遷移
- `clearStorageOnFirstNavigation(page)`: 初回遷移時だけ localStorage を初期化し、再読み込み時は保持

ほかの共通ファイル：

- `fixtures.ts`: 初回遷移時に localStorage を初期化する `test` と、`expect`・`Page`
- `routineForm.ts`: ルーティンの追加フォームの入力（`startRoutine`）と送信（`submitRoutine`）
- `todoListForm.ts`: Todo リストの作成フォームを開く（`openTodoListForm`）、リストの作成（`submitTodoList`）

---

## 関連ドキュメント

- [テストガイド](../docs/03-testing/README.md)
- [機能テストマトリクス](../docs/03-testing/test-matrix.md)
