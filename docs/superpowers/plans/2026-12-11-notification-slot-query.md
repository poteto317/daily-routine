# 実装プラン: 通知スロットクエリ

## 方針メモ

- slots には **全 routine**（非アクティブ・当日外曜日も含む）の算出時刻を入れる。送るかどうかは `shouldNotifyRoutine` / `isNotificationTimeNow` が決める。

## タスク

1. `formatNotificationSlot` / `buildNotificationSlots`（Set 一意化）。1 it に 09:50+15→`"10:05"`、23:50+20→`"00:10"`、同じスロットのもう1本を入れ、期待は重複なしのリテラル配列（計算で作らない）。
2. `saveNotificationSubscription` は `buildNotificationSlots(routines)` のみで `notificationSlots` を書く。既存 storage の set 完全一致へ `notificationSlots: ["09:00"]` を足す。加算・日跨ぎの別 it も置く。
3. `processNotificationSubscriptions`: `formatNotificationSlot(currentHour, currentMinute)` → `where("notificationSlots","array-contains",slot).get()` のみ。  
   - 成功経路: where.get の文書だけ送り、`collection.get` 未呼出。引数 `["notificationSlots","array-contains","09:00"]`。  
   - 空 where: 送信0かつ collection.get 未呼出。  
   - 一致ドキュメントに別時刻 routine を混ぜ、送る id は1件（`isNotificationTimeNow` 維持）。  
   - 曜日・祝日の既存 it を残す。
4. 検証手順: 該当 jest → 変異（pad 削除 / 生 startTime / where→collection.get / 空 where 後 get / Set 削除 / 2本目の時刻判定削除）で該当 it 赤 → 戻して緑。

## 検証

上記タスク4の手順。
