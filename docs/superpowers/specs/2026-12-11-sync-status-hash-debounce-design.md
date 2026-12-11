# 設計: 同期ステータス再計算のデバウンスとイベント抑制

かんばん: [#57](https://scrum-board-ajs5phscdq-an.a.run.app/items/57?project=8)  
切り出し: [#88](https://scrum-board-ajs5phscdq-an.a.run.app/items/88?project=8) 変更カウンタ化

## 背景

ローカル保存のたびに `LOCAL_DATA_UPDATED_AT_EVENT` が発火する（1 保存で 2 回起きうる）。ヘッダー（`headerSyncState`）と設定のクラウド同期 UI（`useCloudSyncStatusState`）がこれを購読し、いずれも `refreshSyncStatusFromStoredRemote` → `setSyncStatusFromComparison` を同期的に呼ぶ。ローカルが新しいと見なすと `collectLocalSyncData` + `stableStringify` + djb2 がメインスレッドで走る。`setSyncStatus` は値が同じでも毎回 `sync-status-changed` を発火し、ヘッダーを再描画させる。

## 決めたこと（推奨案を採用）

1. **(a) デバウンス**: `LOCAL_DATA_UPDATED_AT` 経路だけ、**モジュール単一**のスケジューラで再計算をまとめる。待ち **300ms trailing**、上限 **maxWait 1000ms**（L-399）。走った時点で待ち・上限の両タイマーを取り消し ID を null にし、**次の通知から数え直す**。即時版 `refreshSyncStatusFromStoredRemote` は残し、テスト・明示的な再比較・リモート監視などデバウンス不要な経路は即時のまま。
2. **購読箇所**: `registerHeaderSyncListeners` と `useCloudSyncStatusState` の `LOCAL_DATA_UPDATED_AT` ハンドラを `scheduleRefreshSyncStatusFromStoredRemote` に差し替える。二重購読でもスケジューラは 1 つ。
3. **キャンセル**: `cancelScheduledRefreshSyncStatusFromStoredRemote` は **テストと明示破棄専用**。Header / CloudSync の購読解除（アンマウント）はリスナー削除のみで **cancel しない**（片方の解除がもう片方の保留再計算を消さない）。
4. **(b) イベント抑制**: `setSyncStatus` はマージ後の状態が現在と全フィールド一致なら localStorage 書き込みも `sync-status-changed` も行わない。変わったときだけ従来どおり保存＋発火。
5. **(c) 計測**: 単体テストで (i) 連発スケジュールの呼び出し回数、(ii) 大きめ fixture の 1 回ハッシュの `performance.now()` 所要と stringify バイト数を記録する。
6. **やらないこと（今回スコープ外）**: 変更カウンタでハッシュ自体を廃止する方式（#88）。同期判定の意味を変える変更。ハッシュアルゴリズム変更。`LOCAL_DATA_UPDATED_AT` の発火回数削減（保存経路の整理）。

## 要件

| ID | 要件 |
| --- | --- |
| R1 | 待ち 300・maxWait 1000 は同一モジュールの export 定数。待ちと上限の**早い方**でちょうど 1 回走り、両タイマーを消して次の通知から数え直す |
| R2 | 間隔 100ms 未満の通知を **span &lt; 1000ms** で N 回（例: N=5）→ 静穏 300ms 後の合計実行は **1 回** |
| R3 | 間隔 100ms の通知を静穏なしで継続: t=0 に初回。t=999 で実行 0 回、t=1000 でちょうど 1 回（maxWait）。走ったあと両タイマー解除。続けて 100ms 間隔なら、**次に受けた通知**を起点に再び maxWait 1000 → その 1000ms 後（例: 初回実行が t=1000・直後の次通知が t=1100 なら 2 回目は t=2100）にちょうど +1。t=0 即時実行は不可（L-399） |
| R4 | `cancelScheduledRefreshSyncStatusFromStoredRemote` 呼び出し後は保留タイマー 0・ID null（L-108）。本番の購読解除からは呼ばない |
| R5 | Header / CloudSync の `LOCAL_DATA_UPDATED_AT` は schedule を使う。`setSyncStatusFromComparison` / リモート監視 / 即時 refresh は即時のまま。同期判定の意味は現行と同一 |
| R6 | `setSyncStatus` でマージ結果が現状と等しいときイベント 0 回・ストレージ未変更。1 フィールドでも違えば 1 回発火し detail は全体 |
| R7 | 計測テスト: 「改善前: 即時 N 回で hash N 回」「改善後 R2: schedule N 回で hash 1 回」。fixture のバイト数と 1 回ハッシュ ms をコメントまたは expect メッセージに残す |
| R8 | 変更カウンタ方式は本カード外（#88） |

## 完了条件

計測で 1 タップ相当（連発 LOCAL_DATA_UPDATED）あたりのハッシュ計算がデバウンス後にまとまり、値が変わらない再計算ではヘッダー向け `sync-status-changed` が消える。同期の判定結果（`setSyncStatusFromComparison` の意味）は変わらない。

## 知見

- L-399: trailing + maxWait。走ったら両タイマー解除し次通知から数え直し
- L-108: タイマー解除後 ID を null。cancel はテスト／明示破棄専用
- L-187: 待ち・maxWait・呼び出し回数の期待は定数／リテラルで、実装を外す変異で落ちる形にする
