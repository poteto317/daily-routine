import Observation
import UserNotifications

@MainActor @Observable
final class NotificationCoordinator {
    private let device: NotificationDevice
    private let remote: RoutineSubscription?
    private let now: () -> Date
    private var owner: DailyStore?
    @ObservationIgnored private var restoring = true
    @ObservationIgnored private var signedInAt: Date?
    @ObservationIgnored private var unopened: [DeliveredNotice] = []
    private var generation = UUID()
    private var synced: [NotificationSchedule.Rule]?
    private var purge = false
    private let cleanup: NotificationCleanup
    private var bookedIDs = Set<String>()
    private var lastAlarm: TimerCoordinator.Alarm?
    private var queuedRefresh = false
    private var tokenChanged = false
    @ObservationIgnored private var applying = false
    @ObservationIgnored private var waiting: [CheckedContinuation<Void, Never>] = []

    private(set) var permission = NotificationPermission.checking
    private(set) var next: Date?
    private(set) var reserved = 0
    private(set) var activeRules: Int?
    private(set) var issue: String?
    var cleanupProblem: String? { purge ? issue : nil }
    private(set) var testResult: String?
    private(set) var busy = false
    private(set) var refreshing = false

    var route: Subscription.Route { owner.map { Subscription.Route(local: $0.local) } ?? .local }
    var logs: [NotificationLog] {
        guard let owner, current(owner) else { return [] }
        return (try? NotificationLog.read(owner.local)) ?? []
    }
    var canUseServer: Bool { remote != nil && owner?.canUseCloud == true && owner?.isAnonymous == false }

    init(device: NotificationDevice, remote: RoutineSubscription? = nil, cleanupFile: URL? = nil,
         now: @escaping () -> Date = Date.init) {
        self.cleanup = NotificationCleanup(file: cleanupFile)
        self.device = device
        self.remote = remote
        self.now = now
    }

    func bind(_ store: DailyStore?) async {
        guard store?.isCurrent != false else { return }
        if owner !== store || store == nil {
            // 起動直後の復元だけ、タップが利用者確定に先行する。再ログインには持ち越さない。
            if !restoring || store == nil {
                unopened.removeAll()
                signedInAt = store == nil ? nil : now()
            }
            restoring = false
            if owner != nil {
                remote?.disconnect()
                if !purge { cleanup.begin(booked: bookedIDs) }
                purge = true
            }
            generation = UUID()
            owner = store
            permission = .checking
            next = nil
            activeRules = nil
            synced = nil
            issue = nil
            busy = false
            reserved = 0
            bookedIDs = []
            lastAlarm = nil
            queuedRefresh = false
            tokenChanged = false
            testResult = nil
        }
        await refresh()
    }

    func current(_ store: DailyStore) -> Bool { store.isCurrent && owner === store }

    func refresh(forceServer: Bool = false) async {
        let token = generation
        if forceServer, route == .server || route == .subscribing { tokenChanged = true }
        await reconcile()
        guard generation == token, let owner, current(owner), canUseServer, permission.allowed else { return }
        if busy {
            queuedRefresh = true
            return
        }
        guard route == .server, activeRules != nil else { return }
        if tokenChanged { synced = nil; tokenChanged = false }
        guard let rules = try? rulesForServer(owner), synced != rules else { return }
        await changeDelivery(true, store: owner)
    }

    /// 許可や送信を待つ間の編集・トークン更新を一度にまとめて再評価する。
    private func finish(_ store: DailyStore) {
        guard current(store) else { return }
        busy = false
        guard queuedRefresh else { return }
        queuedRefresh = false
        guard route == .server else { tokenChanged = false; return }
        Task { @MainActor [weak self] in
            guard let self, self.current(store) else { return }
            await self.refresh()
        }
    }

    /// システムへの登録と取り消しは並行実行しない。待機中の編集は最新の状態で再計算する。
    private func reconcile() async {
        let token = generation
        if applying { await withCheckedContinuation { waiting.append($0) } }
        applying = true
        refreshing = true
        defer {
            if waiting.isEmpty {
                applying = false
                refreshing = false
            } else { waiting.removeFirst().resume() }
        }
        guard token == generation else { return }
        var recoveryIssue: String?
        do {
            switch try cleanup.restore() {
            case .none: break
            case .pending: purge = true
            case .damaged:
                recoveryIssue = "通知の削除記録が壊れています。再試行すると端末の通知を再確認し、予約を再開します。"
            }
        } catch {
            recoveryIssue = "前回の通知の削除状況を読み込めませんでした。再試行してください。"
        }
        if recoveryIssue != nil {
            // 復元できなかった ID は同一 UID でも信頼しない。タップで既に OS から消えた分も失効させる。
            purge = true
            cleanup.revoke(Set(unopened.map(\.id)))
            unopened.removeAll()
            signedInAt = now()
        }
        var pending = await device.pendingIDs()
        var history = await device.history()
        guard token == generation else { return }
        if owner == nil || purge {
            // 削除 API には完了応答がない。未配信と表示済みの両方を読み直し、残った分だけ一度再試行する。
            purge = true
            for attempt in 0...2 {
                let ids = pending.filter { $0.hasPrefix(DeviceNotice.namespace) }
                let shown = history.filter { $0.remote || $0.id.hasPrefix(DeviceNotice.namespace) }
                if ids.isEmpty && shown.isEmpty { break }
                // 配信・タップでシステムの一覧から消えても、前の利用者の予約として扱う。
                let shownIDs = Set(shown.map(\.id))
                let remaining = ids.union(shownIDs)
                cleanup.revoke(remaining)
                guard attempt < 2 else {
                    issue = "前の利用者の通知が端末に残っています。削除を再試行してください。"
                    do { try cleanup.saveRemaining(remaining) }
                    catch { issue = "前の利用者の通知が残り、削除状況も保存できませんでした。再試行してください。" }
                    return
                }
                device.remove(pending: ids, shown: shownIDs)
                pending = await device.pendingIDs()
                history = await device.history()
                guard token == generation else { return }
            }
            // 読取エラーでも削除は先送りしない。次回の照合まで記録を残し、新規予約を止める。
            if let recoveryIssue {
                issue = recoveryIssue
                return
            }
            do { try cleanup.cleared() }
            catch {
                issue = "通知の削除完了を記録できませんでした。再試行してください。"
                return
            }
            issue = nil
            purge = false
        }
        guard let store = owner, current(store) else { return }
        var deliveryProblem: String?
        if !unopened.isEmpty {
            let deferred = unopened
            unopened.removeAll()
            do {
                try await recordHistory(deferred, store: store, changed: false, instant: now())
            } catch {
                guard current(store) else { return }
                deferred.forEach(hold)
                deliveryProblem = NotificationIssue.storage.localizedDescription
            }
            guard current(store) else { return }
        }
        let status = await device.permission()
        guard current(store) else { return }
        permission = status
        let input = NotificationInput(store)
        let instant = now()
        let entries = history.filter { $0.remote || $0.id.hasPrefix(DeviceNotice.namespace) }
        let obsolete = entries.filter { entry in
            entry.remote ? route != .server : DeviceNotice.kind(entry.id, owner: store.uid) == nil
        }
        device.remove(pending: [], shown: Set(obsolete.map(\.id)))
        var planned = NotificationReservations(store: store, permission: status, pending: pending, now: instant)
        activeRules = planned.rules?.count
        issue = deliveryProblem ?? planned.issue
        do {
            let valid = { self.current(store) && input == NotificationInput(store) }
            try await planned.apply(device: device, pending: pending, current: valid)
            guard valid() else { return }
            var requests = await device.pendingRequests()
            let installed = Set(requests.map(\.identifier))
            guard valid() else { return }
            if installed != planned.retain {
                // OS が追加を受理した後で上限により枠を外すことがある。空き枠を数え直し、一度だけ補う。
                planned = NotificationReservations(store: store, permission: status, pending: installed, now: now())
                try await planned.apply(device: device, pending: installed, current: valid)
                guard valid() else { return }
                requests = await device.pendingRequests()
                let checked = Set(requests.map(\.identifier))
                guard valid() else { return }
                guard checked == planned.retain else { throw NotificationIssue.reserve }
            }
            remember(planned.confirmed(in: requests, owner: store.uid), store: store, instant: instant)
            let previous = pending.filter { DeviceNotice.kind($0, owner: store.uid) != nil }
            let changed = previous != bookedIDs && planned.issue == nil
            try await recordHistory(entries, store: store, changed: changed, instant: instant)
        } catch {
            guard current(store), input == NotificationInput(store) else { return }
            let actual = await device.pendingRequests()
            guard current(store), input == NotificationInput(store) else { return }
            remember(planned.confirmed(in: actual, owner: store.uid), store: store, instant: instant)
            issue = (error as? NotificationIssue ?? .storage).localizedDescription
        }
    }

    private func remember(_ bookings: [String: Date], store: DailyStore, instant: Date) {
        bookedIDs = Set(bookings.keys)
        next = bookings.values.min()
        reserved = bookings.count
        // 同じ利用者・時刻の通知を再予約した場合、実際に登録を確認した ID だけを戻す。
        cleanup.rebooked(bookedIDs)
        let running = TimerCoordinator.alarm(in: store, now: instant)
        if let alarm = running ?? TimerCoordinator.finishingAlarm(in: store, now: instant),
           bookedIDs.contains(DeviceNotice(owner: store.uid, alarm: alarm).id) {
            lastAlarm = alarm
        }
    }

    private func recordHistory(_ entries: [DeliveredNotice], store: DailyStore, changed: Bool, instant: Date) async throws {
        let own = entries.filter { entry in
            guard !purge, !cleanup.contains(entry.id) else { return false }
            // 同じ UID で再ログインした後に遅れて届く、前のセッションのタップを除く。
            if let signedInAt, entry.date < signedInAt { return false }
            return entry.remote ? canUseServer && route == .server : DeviceNotice.kind(entry.id, owner: store.uid) != nil
        }.sorted { $0.date < $1.date }.suffix(128)
        _ = try NotificationLog.read(store.local)
        guard changed || !own.isEmpty else { return }
        try await store.editLocal { local in
            guard self.current(store) else { throw ProfileError.inactive }
            for entry in own {
                let label = entry.remote ? "サーバー配信" : Self.deliveryLabel(entry.id, store: store)
                try NotificationLog.append(label, date: entry.date, delivery: entry.id, to: &local)
            }
            if changed {
                let text = self.reserved > 0 ? "端末に\(self.reserved)件を予約しました。" : "端末の予約を解除しました。"
                if local["notificationLog"].items.first?["message"].string != text {
                    try NotificationLog.append(text, date: instant, to: &local)
                }
            }
        }
    }

    private static func deliveryLabel(_ id: String, store: DailyStore) -> String {
        switch DeviceNotice.kind(id, owner: store.uid) {
        case .timer: "ポモドーロの通知"
        case .test: "テスト通知"
        default: "ルーティンの通知"
        }
    }

    func presentation(id: String, remote: Bool) -> UNNotificationPresentationOptions {
        guard !purge, !cleanup.contains(id), let owner, current(owner) else { return [] }
        if remote { return route == .server && canUseServer ? [.list, .banner, .sound] : [] }
        switch DeviceNotice.kind(id, owner: owner.uid) {
        case .routine:
            guard bookedIDs.contains(id), route == .local, NotificationSetting.routine.enabled(in: owner.local)
            else { return [] }
            return [.list, .banner, .sound]
        case .timer:
            // フォアグラウンドでは TimerCoordinator.monitor だけが終了音を鳴らす。
            guard NotificationSetting.timer.enabled(in: owner.local), let alarm = lastAlarm,
                  DeviceNotice(owner: owner.uid, alarm: alarm).id == id,
                  let timer = try? Pomodoro.read(owner.local), !timer.paused else { return [] }
            // 画面側が先に区間を確定しても、期限を迎えたばかりの通知だけは表示できる。
            let justFinished = TimerCoordinator.finishingAlarm(in: owner, now: now()) == alarm
            guard justFinished || (timer.id == alarm.id && timer.deadline == alarm.date && bookedIDs.contains(id))
            else { return [] }
            return [.list, .banner]
        case .test: return [.list, .banner, .sound]
        case nil: return []
        }
    }

    /// タップによる起動では OS の履歴や未来の予約に当該 ID が残っていない。
    /// 前面の表示可否とは独立して、保存時に所有者と既読の印を照合する。
    func received(_ notice: DeliveredNotice) async {
        guard notice.remote || notice.id.hasPrefix(DeviceNotice.namespace) else { return }
        if restoring { hold(notice); return }
        if purge { cleanup.revoke([notice.id]); return }
        guard let owner, current(owner) else { return }
        do { try await recordHistory([notice], store: owner, changed: false, instant: now()) }
        catch {
            guard current(owner) else { return }
            hold(notice)
            issue = NotificationIssue.storage.localizedDescription
        }
    }

    private func hold(_ notice: DeliveredNotice) {
        guard !unopened.contains(where: { $0.id == notice.id }) else { return }
        if unopened.count >= 20 { unopened.removeFirst() }
        unopened.append(notice)
    }

    func set(_ key: NotificationSetting, enabled: Bool, store: DailyStore) async throws {
        guard current(store), !busy, key != .routine || route == .local else { throw ProfileError.conflict }
        busy = true
        defer { finish(store) }
        let previous = store.local.fields[key.rawValue]
        try await store.editLocal { local in
            guard current(store), previous == local.fields[key.rawValue],
                  key != .routine || Subscription.Route(local: local) == .local else { throw ProfileError.conflict }
            local[key.rawValue] = .bool(enabled)
        }
        guard current(store) else { return }
        await reconcile()
    }

    func clearLogs(_ store: DailyStore, expected: [NotificationLog]) async throws {
        guard current(store) else { throw ProfileError.inactive }
        try await store.editLocal { local in
            guard current(store), try NotificationLog.read(local) == expected else { throw ProfileError.conflict }
            local.fields.removeValue(forKey: "notificationLog")
        }
    }

    func authorize(_ store: DailyStore) async { await request(store, testing: false) }
    func test(_ store: DailyStore) async { await request(store, testing: true) }

    private func request(_ store: DailyStore, testing: Bool) async {
        guard current(store), !busy else { return }
        busy = true
        testResult = nil
        defer { finish(store) }
        do {
            let status = await device.permission()
            guard current(store) else { return }
            if status == .undetermined { try await device.authorize() }
            guard current(store) else { return }
            await reconcile()
            guard current(store) else { return }
            guard permission.allowed else { throw NotificationIssue.permission }
            if testing {
                let notice = DeviceNotice.test(owner: store.uid)
                do { try await device.add(notice.request) } catch { throw NotificationIssue.reserve }
                guard current(store) else {
                    device.remove(pending: [notice.id], shown: [notice.id])
                    return
                }
            }
            let success = testing ? "テスト通知を送信しました。" : "通知が許可されました。"
            try await log(success, store: store)
            if current(store) { testResult = success }
        } catch {
            guard current(store) else { return }
            let message = (error as? NotificationIssue ?? .storage).localizedDescription
            issue = message
            try? await log(message, store: store)
        }
    }

    private func log(_ message: String, store: DailyStore) async throws {
        try await store.editLocal { local in
            guard current(store) else { throw ProfileError.inactive }
            try NotificationLog.append(message, date: now(), to: &local)
        }
    }
}

extension NotificationCoordinator {
    private func rulesForServer(_ store: DailyStore) throws -> [NotificationSchedule.Rule] {
        guard NotificationSetting.routine.enabled(in: store.local) else { return [] }
        return try NotificationSchedule.rules(store.data, on: JST.day(now()))
    }

    /// 送信前に保留を永続化する。停止の確定前には端末予約を復活させない。
    func changeDelivery(_ enable: Bool, store: DailyStore, expected: NotificationInput? = nil) async {
        guard current(store), !purge, !busy, canUseServer, let remote else { return }
        if let expected, expected != NotificationInput(store) {
            issue = RoutineIssue.changed.localizedDescription
            return
        }
        busy = true
        defer { finish(store) }
        do {
            repeat {
                let before = route
                if enable {
                    guard permission.allowed, NotificationSetting.routine.enabled(in: store.local)
                    else { throw NotificationIssue.permission }
                }
                let rules = enable ? try rulesForServer(store) : []
                _ = try Subscription.body(token: "preview", rules: rules)
                let pending: Subscription.Route = enable ? .subscribing : .stopping
                try await saveRoute(pending, replacing: before, store: store)
                guard current(store) else { return }
                await reconcile()
                guard current(store) else { return }
                let remaining = await device.pendingIDs()
                guard current(store), route == pending else { return }
                if enable {
                    guard permission.allowed else { throw NotificationIssue.permission }
                    guard !remaining.contains(where: { DeviceNotice.kind($0, owner: store.uid) == .routine })
                    else { throw NotificationIssue.pending }
                    if try rulesForServer(store) != rules { continue }
                }
                let confirmed: Bool
                do { confirmed = try await remote.submit(rules, store: store) }
                catch { throw NotificationIssue.uncertain }
                guard current(store), route == pending else { return }
                guard confirmed else { throw NotificationIssue.uncertain }
                try await saveRoute(enable ? .server : .local, replacing: pending, store: store)
                guard current(store) else { return }
                synced = enable ? rules : nil
                if !enable { remote.disconnect() }
                await reconcile()
                guard current(store) else { return }
                if enable, try rulesForServer(store) != rules { continue }
                try await log(enable ? "サーバーに登録しました。" : "端末での予約に戻しました。", store: store)
                return
            } while current(store)
        } catch {
            guard current(store) else { return }
            let message = (error as? RoutineIssue)?.localizedDescription ??
                (error as? NotificationIssue ?? .storage).localizedDescription
            issue = message
            try? await log(message, store: store)
        }
    }

    private func saveRoute(_ value: Subscription.Route, replacing previous: Subscription.Route,
                           store: DailyStore) async throws {
        try await store.editLocal { local in
            guard current(store), Subscription.Route(local: local) == previous else { throw ProfileError.conflict }
            local["notificationRoute"] = .string(value.rawValue)
        }
    }
}
