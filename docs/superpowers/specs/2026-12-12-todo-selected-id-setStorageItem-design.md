# ToDo 選択 ID を setStorageItem 経由にそろえる設計

- 対象カード: スクラムかんばん #70
- 作成日: 2026-12-12
- 基準: main

## 背景

`saveSelectedTodoListId` / `getStoredSelectedTodoListId` が `localStorage` を直接触り、同じファイルの一覧保存（`setStorageItem`）と経路が分かれている。共通口は保存失敗通知と `localDataUpdatedAt` 更新を担うため、直接書きはそれを迂回する。キーは `USER_DATA_KEYS` に入っているが、現状は raw 文字列（JSON 化なし）で書かれている。

## 未確認への回答（推奨）

| 未確認 | 結論 |
| --- | --- |
| 選択 ID を同期対象外のままにするか | **同期対象外のまま。** 端末ローカルの UI 選択。保存口は `setStorageItem` に寄せて失敗検知は通す。ただしクラウド比較用の `localDataUpdatedAt` は進めない（`skipLocalDataUpdatedAt: true`。選択変更でリモート更新表示が消えないようにする）。collect/save には載せない。 |
| 直接書きを「UI 状態」として規約で許すか | **このキーは許さない。** ユーザー単位で永続し `USER_DATA_KEYS` に載るためデータ系扱い。weather / homeView / test-matrix の直接書きは別カード（今回非対象）。 |

## 決めたこと

1. **読書きを共通口へ。**  
   - 保存: `setStorageItem(STORAGE_KEY_SELECTED_TODO_LIST_ID, id)`（`id` は string。JSON 化は共通口）。  
   - 削除: `removeStorageItem` + 未スコープ残存向けに `removeUnscopedStorageItem`（現行の二重削除契約を維持）。  
   - 読込: `getStorageItem<string | null>(..., null)`。

2. **既存 raw 文字列の移行（読込時）。**  
   現行は `setItem(key, id)` で JSON ではない。`getStorageItem` は `JSON.parse` が throw → catch して default `null`。  
   **条件:** `getStorageItem` が null **かつ** スコープキーの raw `getItem` が非 null のとき、その文字列を返す。  
   - raw `getItem` は `window` 無し・例外時は null（現行どおり。裸の getItem で描画を落とさない）。  
   - 書き直し `setStorageItem` は **getSnapshot の外へ遅延**（`queueMicrotask` / `setTimeout(0)`）。描画中の `LOCAL_DATA_UPDATED_AT_EVENT` で他購読が setState しないようにする。  
   - 書き直しが false（失敗）でも **raw 文字列を戻り値として返す**（選択を null に落とさない。次回読込で再試行可）。  
   raw 読取は移行専用に残す（完了条件は「通常の JSON 読書きの直呼び禁止」。移行用 raw get は許容）。

3. **例外を握りつぶさない。**  
   現行 `catch { ignore }` をやめ、共通口の失敗経路（`runStorageWrite` / 失敗イベント）に任せる。

4. **非対象:** weather/cache、homeViewPersistence、test-matrix の直接書き。同期レジストリへの選択 ID 追加。キー名変更。

5. **テスト:**  
   - 成功保存: 値は残り、`localDataUpdatedAt` / `LOCAL_DATA_UPDATED_AT_EVENT` は動かない。  
   - 失敗保存: 失敗通知が飛び、時刻は進まない。  
   - raw 旧形式からの読込移行（遅延 JSON 化。時刻・イベントは動かない）。  
   - null 削除でスコープ＋未スコープが消え、時刻も不変。

## 完了条件

ToDo 選択 ID の通常の永続化が `getStorageItem` / `setStorageItem` / `removeStorageItem`（＋未スコープ削除）経由になること。移行用のスコープ raw `getItem` 以外に、選択 ID の JSON 読書き直呼びが残らないこと。旧 raw 値が読め、同期 collect には載せないこと。
