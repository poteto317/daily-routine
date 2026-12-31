import SwiftUI

struct PomodoroView: View {
    @Environment(DailyStore.self) private var store
    @Environment(AppNavigation.self) private var navigation
    @State private var operation = TimerOperation()
    @State private var editor: Pomodoro.MinuteDraft?

    var body: some View {
        let settings = try? Pomodoro.Settings(store.data)
        let timer = try? Pomodoro.read(store.local)
        let raw = store.local.fields[Pomodoro.key]
        DailyPage("ポモドーロ", systemImage: "timer", subtitle: LogText.day(store.today)) {
            LogColumns {
                DailySection("タイマー", systemImage: "clock") {
                    if timer == nil, let raw {
                        Label(TimerIssue.pomodoro.localizedDescription, systemImage: "exclamationmark.triangle")
                        discard(raw)
                    } else if let settings {
                        controls(timer, settings: settings)
                    } else {
                        Text(TimerIssue.settings.localizedDescription).foregroundStyle(DailyTheme.warm)
                    }
                    TimerFeedback(operation: operation)
                }
            } right: {
                VStack(spacing: 16) {
                    today
                    intervals(settings, timer: timer)
                    announcements
                }
            }
            .disabled(operation.busy || !store.isCurrent)
        }
        .sheet(item: $editor) { PomodoroSettingsEditor(initial: $0) }
    }

    @ViewBuilder
    private func controls(_ timer: Pomodoro?, settings: Pomodoro.Settings) -> some View {
        let phase = timer?.phase ?? .idle
        let running = timer?.deadline != nil
        let paused = timer?.paused == true
        let minutes = (running || paused) ? timer?.minutes ?? settings.focus : settings.minutes(for: phase)
        let tint = phase == .break ? DailyTheme.teal : (phase == .focus ? DailyTheme.warm : DailyTheme.blue)
        TimerReadout(anchor: timer?.deadline) { now in
            let left = running || paused ? timer?.left(at: now) ?? 0 : Double(minutes * 60)
            let progress = Pomodoro.progress(phase, timeLeft: left, focusMinutes: minutes, breakMinutes: minutes)
            let expired = running && left <= 0
            PomodoroDial(phase: phase, paused: paused, seconds: Int(ceil(left)), progress: progress, tint: tint)
            if expired, let raw = store.local.fields[Pomodoro.key] {
                Button("完了を再確認", systemImage: "arrow.clockwise") {
                    operation.perform { try await TimerCoordinator.reconcile(store) }
                }
                .buttonStyle(.bordered).controlSize(.large)
                discard(raw)
            } else {
                TimerActionButton(title: running ? "一時停止" : (paused ? "再開" : "スタート"),
                                  symbol: running ? "pause.fill" : "play.fill", tint: tint) {
                    act(running ? .pause : .start, expected: timer)
                }
                .accessibilityIdentifier("pomodoro.primary")
                RecordActions {
                    Button("リセット", systemImage: "arrow.counterclockwise") { act(.reset, expected: timer) }
                        .disabled(timer == nil)
                        .accessibilityIdentifier("pomodoro.reset")
                    if phase == .focus {
                        Button("休憩へ", systemImage: "forward.end.fill") { act(.skip, expected: timer) }
                            .accessibilityHint("集中回数を増やさず、休憩に切り替えます")
                            .accessibilityIdentifier("pomodoro.skip")
                    }
                }
                .buttonStyle(.bordered)
                .frame(maxWidth: .infinity)
            }
        }
    }

    private var today: some View {
        DailySection("今日の完了", systemImage: "checkmark.circle.fill", tint: DailyTheme.teal) {
            if let count = try? Pomodoro.count(on: store.today, in: store.data) {
                Text("\(count) 回")
                    .font(.largeTitle.bold())
                    .foregroundStyle(DailyTheme.teal)
                    .accessibilityLabel("今日の完了 \(count)回")
                    .accessibilityIdentifier("pomodoro.completed")
            } else {
                Text(TimerIssue.count.localizedDescription).foregroundStyle(DailyTheme.warm)
            }
        }
    }

    private func intervals(_ settings: Pomodoro.Settings?, timer: Pomodoro?) -> some View {
        DailySection("集中と休憩", systemImage: "slider.horizontal.3") {
            if let settings {
                Text("集中 \(settings.focus)分　休憩 \(settings.rest)分").font(.headline)
                if let timer, timer.paused || timer.deadline != nil, timer.minutes != settings.minutes(for: timer.phase) {
                    Text("変更した時間は次の区間から反映します。").foregroundStyle(DailyTheme.warm)
                }
            }
            Text("終了すると次の区間に切り替わります。準備ができたらスタートしてください。")
                .font(.subheadline).foregroundStyle(DailyTheme.caption)
            Button("時間を変更", systemImage: "clock.badge.checkmark") { editor = Pomodoro.MinuteDraft(store.data) }
                .buttonStyle(.bordered).controlSize(.large)
                .accessibilityIdentifier("pomodoro.settings")
        }
    }

    private var announcements: some View {
        DailySection("終了のお知らせ", systemImage: "bell.badge.fill") {
            Toggle("終了音", isOn: Binding(
                get: { store.local["pomodoroSound"].bool ?? true },
                set: { enabled in
                    operation.perform { try await store.editLocal { $0["pomodoroSound"] = .bool(enabled) } }
                }
            ))
            .frame(minHeight: 44)
            .accessibilityIdentifier("pomodoro.sound")
            Text("アプリを閉じている間のお知らせは、通知設定でポモドーロの通知を許可してください。")
                .font(.subheadline).foregroundStyle(DailyTheme.caption)
            Button("通知設定", systemImage: "bell") { navigation.open("notifications") }
                .buttonStyle(.bordered).controlSize(.large)
        }
    }

    private func act(_ action: Pomodoro.Action, expected: Pomodoro?) {
        let now = Date()
        operation.perform {
            let completed = try await TimerCoordinator.control(action, store: store, expected: expected, now: now)
            store.refreshClock()
            if completed, store.isCurrent, store.local["pomodoroSound"].bool ?? true,
               let due = expected?.deadline, (0...2).contains(Date().timeIntervalSince(due)) {
                TimerChime.play()
            }
        }
    }

    private func discard(_ raw: J) -> some View {
        DeleteRecordButton("この区間", message: "この区間の未確定の回数は加算しません。過去の完了回数は残ります。") {
            try await TimerCoordinator.discard(store, expected: raw)
        }
    }
}

private struct PomodoroDial: View {
    let phase: Pomodoro.Phase
    let paused: Bool
    let seconds: Int
    let progress: Double
    let tint: Color
    @ScaledMetric(relativeTo: .largeTitle) private var fontSize: CGFloat = 52

    var body: some View {
        let label = phase == .break ? "休憩" : (phase == .focus ? "集中" : "集中の準備")
        ZStack {
            Circle().strokeBorder(tint.opacity(0.12), lineWidth: 12)
            Circle().trim(from: 0, to: progress / 100)
                .stroke(tint, style: StrokeStyle(lineWidth: 12, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .padding(6)
            VStack(spacing: 5) {
                Text(label).font(.headline).foregroundStyle(tint)
                Text(TimerText.minute(seconds))
                    .font(.system(size: fontSize, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                Text(paused ? "一時停止中" : "\(Int(progress))%")
                    .font(.subheadline).foregroundStyle(DailyTheme.caption)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.45)
            .padding(.horizontal, 24)
        }
        .aspectRatio(1, contentMode: .fit)
        .frame(maxWidth: 280)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label + (paused ? " 一時停止中" : ""))
        .accessibilityValue("残り\(TimerText.spoken(seconds))、\(Int(progress))%")
        .accessibilityIdentifier("pomodoro.time")
    }
}
