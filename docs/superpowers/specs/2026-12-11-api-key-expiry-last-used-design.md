# 設計: API キーの有効期限と最終使用日時

かんばん: [#52](https://scrum-board-ajs5phscdq-an.a.run.app/items/52?project=8)  
切り出し: [#79](https://scrum-board-ajs5phscdq-an.a.run.app/items/79?project=8) 読み取り専用スコープ、[#80](https://scrum-board-ajs5phscdq-an.a.run.app/items/80?project=8) 書き込み頻度上限

## 背景

agent API のキー認証は `apiKeys` の存在と `uid` のみ。期限・最終使用・種別が無い。漏えい時は利用者が削除するまで読み書きされ続ける。

## 決めたこと（推奨案を採用）

1. **TTL 定数**: `API_KEY_TTL_MS = 90 * 24 * 60 * 60 * 1000`（ミリ秒。暦日や DST は使わない）。クライアントの発行コードだけがこの定数で `expiresAt` を計算する。Functions の期限判定は **保存済み `expiresAt` と現在時刻の比較のみ**（定数で `createdAt + TTL` を再計算しない）。
2. **発行時のフィールド**:
   - `createdAt: serverTimestamp()`（現行どおり。rules は `createdAt == request.time`）
   - `expiresAt: Timestamp.fromMillis(Date.now() + API_KEY_TTL_MS)`（クライアント時計。rules は型と未来であることだけ見る）
3. **rules create（現行条件を残して拡張）**:
   - 現行: `request.auth != null`、`keyHash` が `^[0-9a-f]{64}$`、`uid == request.auth.uid`、`createdAt == request.time`
   - 追加: `keys().hasOnly(["uid", "createdAt", "expiresAt"])`、`expiresAt` が timestamp、`expiresAt > request.time`、かつ `expiresAt <= request.time + duration.value(91, 'd')`（TTL 90 日＋時計ずれ 1 日の上限。任意の遠い未来を許さない）
   - `allow update: if false` は維持（`lastUsedAt` は Admin SDK のみ）
   - クライアント定数 `API_KEY_TTL_MS` と rules の 91 日上限の関係は `rulesConsistency` 系テストで突合する
4. **期限切れ判定（`resolveUidByApiKey`）**: `expiresAt` 欠落・Timestamp でない・`now >= expiresAt.toMillis()` なら `null`。既存の期限なしキーも拒否（再発行が必要）。`createdAt + TTL` の再計算はしない。
5. **最終使用日時**: 認証成功（uid を返す直前）に Admin で `lastUsedAt: FieldValue.serverTimestamp()` を update。update 失敗はログし、**uid は返す**（解決成功と更新成否を分離。更新失敗を認証失敗にしない）。
6. **UI の「発行済み」**: `hasApiKey` はドキュメント存在のまま。期限切れでも画面は発行済みと出せる。API だけ拒否する。再発行は既存の失効／再発行フロー。
7. **やらないこと**: 読み取り専用（#79）、書き込み頻度上限（#80）、**期限の画面表示**、**既存ドキュメントへの `expiresAt` 埋め戻し／移行ジョブ**。

## 要件

| ID | 要件 |
| --- | --- |
| R1 | 新規発行で `expiresAt` が入り、その時刻は発行時 `Date.now() + API_KEY_TTL_MS`（テストで定数使用を固定） |
| R2 | `now >= expiresAt` で `resolveUidByApiKey` が null |
| R3 | `expiresAt` 欠落・非 Timestamp で null |
| R4 | 有効キー解決後に Admin が `lastUsedAt` を `serverTimestamp()` で update する |
| R4b | `lastUsedAt` update が失敗しても uid は返し、`null` にしない（テストで固定） |
| R5 | rules create は現行条件＋`expiresAt` 必須＋未来かつ 91 日以内。クライアント update 不可 |
| R6 | #79 / #80・期限 UI・既存埋め戻しは本カード外 |

## 完了条件（#52）

- 期限切れキーで uid 解決が拒否される
- 有効キー使用時に `lastUsedAt` が更新される
- 新規発行に `expiresAt` が付く

## 知見

- L-002: `expiresAt` 欠落を許可に倒さない
- L-021: rules create の hasOnly / 必須フィールド（現行条件を消さない）
- L-001: lastUsedAt 更新失敗と uid 解決成功を混同しない
