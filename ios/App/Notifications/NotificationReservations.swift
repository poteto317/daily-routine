import UserNotifications

/// 予約に影響する変更だけを監視する。ログの保存は新しい予約のきっかけにしない。
struct NotificationInput: Equatable {
    let session: UUID
    let day: String
    let routines: J
    let progress: J
    let history: J
    let routineEnabled: Bool
    let timer: J
    let alerts: Bool
    let sound: Bool
    let route: Subscription.Route

    @MainActor
    init(_ store: DailyStore) {
        session = store.sessionID
        day = store.today
        routines = store.data["routines"]
        progress = store.data["dailyProgress"]
        history = store.data["dailyHistory"][day]
        routineEnabled = NotificationSetting.routine.enabled(in: store.local)
        timer = store.local[Pomodoro.key]
        alerts = NotificationSetting.timer.enabled(in: store.local)
        sound = NotificationSetting.sound.enabled(in: store.local)
        route = Subscription.Route(local: store.local)
    }
}

@MainActor
struct NotificationReservations {
    let plan: [DeviceNotice]
    let retain: Set<String>
    let rules: [NotificationSchedule.Rule]?
    let issue: String?

    init(store: DailyStore, permission: NotificationPermission, pending: Set<String>, now: Date) {
        var problem: String?
        let current = NotificationInput(store)
        var valid: [NotificationSchedule.Rule]?
        do { valid = try NotificationSchedule.rules(store.data, on: JST.day(now)) }
        catch { problem = error.localizedDescription }
        rules = valid
        let local = permission.allowed && current.routineEnabled && current.route == .local
        // 他機能の予約は必ず維持する。壊れた予定を削除と取り違えず、直前の予約を維持する。
        let reserved = pending.filter { id in
            !id.hasPrefix(DeviceNotice.namespace) ||
                (local && valid == nil && DeviceNotice.kind(id, owner: store.uid) == .routine)
        }
        var available = max(0, NotificationSchedule.capacity - reserved.count)
        var notices: [DeviceNotice] = []
        // 利用者が開始したタイマーの枠を残して、残りを近い順に使う。
        let running = TimerCoordinator.alarm(in: store, now: now)
        if permission.allowed, let alarm = running ?? TimerCoordinator.finishingAlarm(in: store, now: now) {
            let notice = DeviceNotice(owner: store.uid, alarm: alarm)
            // 秒未満の切り上げを待っている予約だけを保持し、既に配信された通知は再登録しない。
            if running != nil || pending.contains(notice.id) {
                if available > 0 {
                    notices.append(notice)
                    available -= 1
                } else { problem = problem ?? NotificationIssue.reserve.localizedDescription }
            }
        }
        if local, let rules = valid, !rules.isEmpty {
            if available == 0 { problem = problem ?? NotificationIssue.reserve.localizedDescription }
            let events = NotificationSchedule.upcoming(rules, after: now, limit: available)
            notices += events.map { DeviceNotice(owner: store.uid, event: $0) }
        }
        let seen = Set(store.local["notificationSeen"].items.compactMap(\.string))
        plan = notices.filter { !seen.contains(DeviceNotice.digest($0.id)) }.sorted {
            ($0.date ?? .distantFuture) < ($1.date ?? .distantFuture)
        }
        retain = reserved.union(plan.map(\.id))
        issue = problem
    }

    /// 再起動直後も、予定の破損で維持した予約は OS の登録日時から復元する。
    func confirmed(in requests: [UNNotificationRequest], owner: String) -> [String: Date] {
        var bookings = [String: Date]()
        for request in requests where retain.contains(request.identifier) {
            guard let trigger = request.trigger as? UNCalendarNotificationTrigger,
                  let kind = DeviceNotice.kind(request.identifier, owner: owner), kind != .test,
                  let date = JST.calendar.date(from: trigger.dateComponents) else { continue }
            bookings[request.identifier] = date
        }
        return bookings
    }

    /// インストール中の利用者変更にも対応する。別世代の完了通知は取り消す。
    func apply(device: NotificationDevice, pending: Set<String>, current: () -> Bool) async throws {
        device.remove(pending: pending.subtracting(retain), shown: [])
        var failed = false
        for notice in plan where !pending.contains(notice.id) {
            guard current() else { throw ProfileError.inactive }
            do { try await device.add(notice.request) } catch { failed = true }
            if !current() {
                device.remove(pending: [notice.id], shown: [notice.id])
                throw ProfileError.inactive
            }
        }
        if failed { throw NotificationIssue.reserve }
    }
}
