import Foundation

@MainActor
enum TimerCoordinator {
    struct Alarm: Equatable {
        let id: String
        let date: Date
        let phase: Pomodoro.Phase
        let sound: Bool
    }

    static func alarm(in store: DailyStore, now: Date = Date()) -> Alarm? {
        guard store.isCurrent, store.local["pomodoroAlerts"].bool ?? true,
              let timer = try? Pomodoro.read(store.local), let date = timer.deadline, date > now
        else { return nil }
        return Alarm(id: timer.id, date: date, phase: timer.phase, sound: store.local["pomodoroSound"].bool ?? true)
    }

    /// 端末の通知時刻は秒単位。期限と OS の配信の間だけ、完了した区間を照合する。
    /// 予約の追加には使わない。前回の通知情報はタイマー本体の読込・進行には不要。
    static func finishingAlarm(in store: DailyStore, now: Date) -> Alarm? {
        guard store.isCurrent, store.local["pomodoroAlerts"].bool ?? true,
              let timer = try? Pomodoro.read(store.local), !timer.paused else { return nil }
        if let due = timer.deadline {
            guard (0...2).contains(now.timeIntervalSince(due)) else { return nil }
            return Alarm(id: timer.id, date: due, phase: timer.phase, sound: store.local["pomodoroSound"].bool ?? true)
        }
        let prior = store.local[Pomodoro.key]["completedAlarm"]
        guard let id = prior["id"].string, !id.isEmpty, id != timer.id,
              let phase = prior["phase"].string.flatMap(Pomodoro.Phase.init(rawValue:)),
              phase != .idle, phase != timer.phase,
              let seconds = prior["due"].double, (0..<253_402_268_400).contains(seconds),
              let sound = prior["sound"].bool else { return nil }
        let date = Date(timeIntervalSince1970: seconds)
        guard (0...2).contains(now.timeIntervalSince(date)) else { return nil }
        return Alarm(id: id, date: date, phase: phase, sound: sound)
    }

    @discardableResult
    static func reconcile(_ store: DailyStore, now: Date = Date()) async throws -> Bool {
        try await update(store, expected: Pomodoro.read(store.local), now: now, action: nil)
    }

    @discardableResult
    static func control(_ action: Pomodoro.Action, store: DailyStore,
                        expected: Pomodoro?, now: Date = Date()) async throws -> Bool {
        try await update(store, expected: expected, now: now, action: action)
    }

    private static func update(_ store: DailyStore, expected: Pomodoro?, now: Date,
                               action: Pomodoro.Action?) async throws -> Bool {
        var completed = false
        try await store.editBoth { data, local in
            let timer = try Pomodoro.read(local)
            guard timer == expected else { return }
            if let timer, let due = timer.deadline, due <= now {
                let settings = try Pomodoro.Settings(data)
                let transition = Pomodoro.completion(timer.phase, focusMinutes: settings.focus, breakMinutes: settings.rest)
                if transition.shouldIncrementPomodoros {
                    let day = JST.day(due)
                    let count = try Pomodoro.count(on: day, in: data)
                    guard count < 9_007_199_254_740_991 else { throw TimerIssue.count }
                    data["pomodoroHistory"][day]["date"] = .string(day)
                    data["pomodoroHistory"][day]["completedPomodoros"] = .int(count + 1)
                }
                try Pomodoro.ready(transition.nextState, data: data).save(to: &local)
                // 直前のスキップと自然完了を区別する。次の操作では区間ごと置き換わる。
                if local["pomodoroAlerts"].bool ?? true, now.timeIntervalSince(due) <= 2 {
                    local[Pomodoro.key]["completedAlarm"] = [
                        "id": .string(timer.id), "phase": .string(timer.phase.rawValue),
                        "due": .double(due.timeIntervalSince1970), "sound": .bool(local["pomodoroSound"].bool ?? true)
                    ]
                }
                completed = true
            } else if let action {
                try Pomodoro.apply(action, to: timer, data: data, local: &local, now: now)
            }
        }
        return completed
    }

    /// 起動・復帰時は過ぎた期限の回数だけを確定する。表示中に迎えた期限でのみ終了音を鳴らす。
    static func monitor(_ store: DailyStore, now: () -> Date = Date.init,
                        wait: (TimeInterval) async throws -> Void = { try await Task.sleep(for: .seconds($0)) },
                        play: () -> Void) async throws {
        guard store.isCurrent, let timer = try Pomodoro.read(store.local), let due = timer.deadline else { return }
        var instant = now()
        let activeBeforeDeadline = instant < due
        while instant < due {
            // 時刻の変更や長い休止があっても、復帰するたび壁時計と対象を照合する。
            try await wait(min(60, due.timeIntervalSince(instant)))
            try Task.checkCancellation()
            guard store.isCurrent, try Pomodoro.read(store.local) == timer else { return }
            instant = now()
        }
        let completed = try await update(store, expected: timer, now: instant, action: nil)
        if completed, activeBeforeDeadline, store.isCurrent, store.local["pomodoroSound"].bool ?? true,
           (0...2).contains(now().timeIntervalSince(due)) {
            play()
        }
    }

    static func discard(_ store: DailyStore, expected: J) async throws {
        try await store.editLocal { local in
            guard local.fields[Pomodoro.key] == expected else { throw ProfileError.conflict }
            local.fields.removeValue(forKey: Pomodoro.key)
        }
    }
}
