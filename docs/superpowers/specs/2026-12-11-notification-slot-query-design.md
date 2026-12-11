# 設計: 通知スケジューラの時刻スロット絞り込み

かんばん: [#59](https://scrum-board-ajs5phscdq-an.a.run.app/items/59?project=8)

## 背景

毎分の cron が `notificationSubscriptions` を全件取得し、各端末の routines 内で時刻一致を判定している。登録数 N に比例して日次読み取りが約 N×1440 になる。

## 決めたこと（推奨）

1. **(a) 採用**: 登録ドキュメントに `notificationSlots: string[]`（ゼロ埋め `"HH:MM"`）を正規化保存する。値は各 routine の `calculateNotificationTime`（`startTime` + `notificationMinutes`、日跨ぎ折り返し）から一意集合にする。共通フォーマッタ `formatNotificationSlot(hour, minute)` を保存とクエリで共有する。
2. **クエリ鍵**: `getCurrentNotificationContext` の `currentHour` / `currentMinute` を同じフォーマッタで `"HH:MM"` にする（ログの非ゼロ埋め文字列は使わない）。
3. **クエリ**: `where("notificationSlots", "array-contains", currentSlot)`。曜日・祝日は `shouldNotifyRoutine`、**routine ごとの時刻一致は `isNotificationTimeNow` を残す**（1 ドキュメントに複数 routine があるため）。
4. **(b) 見送り**: 時刻ごとのバケットドキュメント。
5. **書き込み**: `saveNotificationSubscription`（`syncRoutines` 経由）のみが slots を書く。トークン登録専用パスは無い。
6. **移行**: slots 無しの旧ドキュメントはクエリに載らず、**次の syncRoutines まで通知が欠ける**。全件フォールバックは入れない。バックフィルは別カード。
7. **完了条件**: 1 回の cron の読み取りが「その HH:MM を slots に持つ登録数」に比例し、全登録数には比例しない。**移行済み登録**は従来どおり届く。未移行は届かない。

## 要件

| ID | 要件 |
| --- | --- |
| R1 | 登録保存時に `notificationSlots` を共通フォーマッタで書く |
| R2 | cron は context 由来のゼロ埋め HH:MM で `array-contains` |
| R3 | `shouldNotifyRoutine` と `isNotificationTimeNow` を残す |
| R4 | テストリテラル: `"09:05"`、加算 `"10:05"`（09:50+15）、日跨ぎ `"00:10"`（23:50+20）。生 startTime / パディング欠落の変異で落ちること |
| R5 | プロセッサは `where("notificationSlots","array-contains", slot)` を呼ぶことをリテラル固定。全件 `get()` や空結果フォールバックに戻す変異で落ちること |

## 知見

- L-187: スロット文字列はリテラル期待
