import SwiftUI

struct WorkTrackerView: View {
    @Environment(DailyStore.self) private var store
    @State private var book: WorkBook?

    var body: some View {
        DailyPage("作業記録", systemImage: "stopwatch.fill", subtitle: LogText.day(store.today), tint: DailyTheme.teal) {
            if let book {
                let measurement = Result { () throws -> (WorkTimer?, WorkForm) in
                    let timer = try WorkTimer.read(store.local)
                    let draft = try timer.map { try WorkForm.draft(in: store.local, for: $0.id) }
                    return (timer, draft ?? WorkForm())
                }
                switch measurement {
                case .success(let (timer, draft)):
                    WorkMeasurement(timer: timer, draft: draft, book: book)
                        .id(timer?.id)
                case .failure(let error):
                    unreadable(error, timer: store.local.fields[WorkTimer.key], draft: store.local.fields[WorkForm.key])
                }
                WorkHistoryView(book: book)
            } else {
                ProgressView("履歴を確認中…")
            }
        }
        .onChange(of: store.revision, initial: true) { book = WorkBook(store.data) }
        .disabled(!store.isCurrent)
    }

    private func unreadable(_ error: Error, timer: J?, draft: J?) -> some View {
        DailySection("作業タイマーを確認してください", systemImage: "exclamationmark.triangle", tint: DailyTheme.warm) {
            Text(error.localizedDescription)
            DeleteRecordButton("未保存の計測と下書き", message: "現在の作業時間と入力内容を破棄します。過去の作業履歴は残ります。") {
                try await store.editLocal { local in
                    guard local.fields[WorkTimer.key] == timer, local.fields[WorkForm.key] == draft
                    else { throw ProfileError.conflict }
                    WorkTimer.clear(&local)
                }
                store.workDraft.clear()
            }
        }
    }
}

private struct WorkMeasurement: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.scenePhase) private var scene
    @State private var operation = TimerOperation()
    @State private var editor: WorkDraftInput
    @State private var discarding = false

    let timer: WorkTimer?
    let draft: WorkForm
    let book: WorkBook

    init(timer: WorkTimer?, draft: WorkForm, book: WorkBook) {
        self.timer = timer
        self.draft = draft
        self.book = book
        _editor = State(initialValue: WorkDraftInput(draft))
    }

    var body: some View {
        let finalizing = timer.map(store.workDraft.isFinalizing) ?? false
        let conflict = timer.flatMap { store.workDraft.conflict(for: $0, editor: editor, disk: draft) }
        let editingElsewhere = timer.map { store.workDraft.editingElsewhere(for: $0, editor: editor) } ?? false
        LogColumns {
            dial
        } right: {
            today
        }
        .disabled(finalizing || operation.busy || discarding || conflict != nil || editingElsewhere)
        if finalizing && !operation.busy {
            ProgressView("別の画面で計測を更新中…")
        } else if editingElsewhere {
            Label("別の画面に未保存の入力があります。その画面で保存するか、画面を閉じてください。",
                  systemImage: "square.on.square")
                .font(.subheadline).foregroundStyle(DailyTheme.warm)
        }
        if let timer, !timer.running {
            DailySection("作業内容を記録", systemImage: "square.and.pencil", tint: DailyTheme.teal) {
                WorkFormFields(form: Binding(get: { editor.form }, set: { form in
                    // onChange を待たず、その場で別ウィンドウの確定処理と照合する。
                    guard store.isCurrent, !store.workDraft.isFinalizing(timer) else { return }
                    editor.form = form
                    store.workDraft.changed(editor, for: timer)
                }), book: book, currentSeconds: timer.elapsed / 1_000)
                    .disabled(conflict != nil)
                if let conflict {
                    WorkDraftChoices(conflict: conflict, editor: editor, operation: operation)
                } else if let issue = editor.issue {
                    Label(issue, systemImage: "exclamationmark.triangle")
                        .foregroundStyle(DailyTheme.warm).font(.subheadline)
                        .accessibilityIdentifier("work.draft.failure")
                    if draft == editor.saved {
                        Button("下書きの保存を再試行", systemImage: "arrow.clockwise") {
                            operation.perform { await editor.persist(for: timer, store: store) }
                        }
                        .buttonStyle(.bordered).controlSize(.large)
                        .accessibilityIdentifier("work.draft.retry")
                    }
                }
                Text("保存した日の履歴に追加します。").font(.footnote).foregroundStyle(DailyTheme.caption)
                TimerFeedback(operation: operation)
                RecordActions {
                    Button("記録を保存", systemImage: "checkmark") { save(timer) }
                        .dailyProminent()
                        .disabled(editor.form.title.isEmpty)
                        .accessibilityIdentifier("work.save")
                    Button("計測を破棄", role: .destructive) { discarding = true }
                        .buttonStyle(.bordered)
                        .accessibilityIdentifier("work.discard")
                }
                .disabled(conflict != nil || editingElsewhere)
            }
            .disabled(finalizing || operation.busy)
            .modifier(DraftProtection(editing: editor.form != editor.saved))
            .confirmationDialog("この計測を破棄しますか？", isPresented: $discarding, titleVisibility: .visible) {
                Button("破棄する", role: .destructive) { act(.discard) }
                Button("キャンセル", role: .cancel) {}
            } message: {
                Text("\(TimerText.work(timer.elapsed / 1_000)) の計測と入力した内容を破棄します。過去の記録には影響しません。")
            }
            .onAppear {
                if editor.form == editor.saved, let restored = store.workDraft.take(for: timer) {
                    self.editor = restored
                    restored.receive(draft)
                }
            }
            .onChange(of: draft, initial: true) {
                editor.receive(draft)
                if editor.form == editor.saved { store.workDraft.release(editor) }
            }
            .task(id: DraftKey(timer: timer, input: editor.form)) {
                guard editor.needsAutosave else { return }
                do { try await Task.sleep(for: .milliseconds(400)) }
                catch { return }
                await editor.persist(for: timer, store: store)
            }
            .onDisappear {
                editor.flush(for: timer, store: store)
                let latest = try? WorkForm.draft(in: store.local, for: timer.id)
                self.editor = WorkDraftInput(latest ?? draft)
            }
            .onChange(of: scene) {
                if scene != .active, editor.form != editor.saved {
                    Task { await editor.persist(for: timer, store: store) }
                }
            }
        }
    }

    private var dial: some View {
        let running = timer?.running == true
        let status = running ? "作業中" : (timer == nil ? "ストップウォッチ" : "停止中")
        return DailySection(status, systemImage: running ? "waveform" : "stopwatch", tint: DailyTheme.teal) {
            TimerReadout(anchor: timer?.anchor) { now in
                let seconds = timer?.seconds(at: now) ?? 0
                Text(TimerText.work(seconds))
                    .font(.system(.largeTitle, design: .rounded).weight(.semibold))
                    .foregroundStyle(running ? DailyTheme.teal : DailyTheme.blue)
                    .lineLimit(1).minimumScaleFactor(0.45)
                    .frame(maxWidth: .infinity, minHeight: 65)
                    .accessibilityLabel("計測時間")
                    .accessibilityValue(TimerText.spoken(seconds))
                    .accessibilityIdentifier("work.elapsed")
            }
            TimerActionButton(title: running ? "ストップ" : (timer == nil ? "スタート" : "再開"),
                              symbol: running ? "stop.fill" : "play.fill",
                              tint: running ? DailyTheme.warm : DailyTheme.teal) {
                act(running ? .stop : .start)
            }
            .accessibilityIdentifier("work.primary")
            if timer?.running != false { TimerFeedback(operation: operation) }
        }
    }

    private var today: some View {
        let rows = book.records(day: store.today, period: .day)
        let total = TimerText.total(rows)
        return DailySection("今日の合計作業時間", systemImage: "sum", tint: DailyTheme.teal) {
            Text(total).font(.title.bold())
                .foregroundStyle(DailyTheme.teal).lineLimit(1).minimumScaleFactor(0.5)
                .accessibilityLabel("今日の合計 \(total)")
            Text("\(rows.count) セッション").foregroundStyle(DailyTheme.caption)
            if book.invalidDays.contains(store.today) {
                Text("読み取れない記録を除いた合計です。").font(.footnote).foregroundStyle(DailyTheme.warm)
            }
        }
    }

    private struct DraftKey: Equatable {
        let timer: WorkTimer
        let input: WorkForm
    }

    private func perform(_ change: @escaping @MainActor () async throws -> Void) {
        let editor = self.editor
        operation.perform {
            if let timer, !timer.running {
                try await store.workDraft.withFinalization(of: timer, editor: editor, operation: change)
            } else {
                try await change()
            }
        }
    }

    private func act(_ action: WorkTimer.Action) {
        let now = Date()
        let editor = self.editor
        let input = editor.form
        perform {
            try await store.editLocal { local in
                guard try WorkTimer.read(local) == timer else { throw ProfileError.conflict }
                if let timer, !timer.running {
                    try store.workDraft.requireResolved(for: timer, editor: editor, local: local)
                    try input.saveDraft(in: &local, for: timer.id, replacing: editor.saved)
                }
                try WorkTimer.control(action, local: &local, expected: timer, now: now)
            }
            if let timer, action == .discard { store.workDraft.finish(timer) }
            if action == .start {
                if let timer { store.workDraft.saved(input, for: timer, by: editor) }
                editor.reload(input)
            }
        }
    }

    private func save(_ timer: WorkTimer) {
        let now = Date()
        let editor = self.editor
        let input = editor.form
        perform {
            store.refreshClock(now)
            try await store.editBoth { data, local in
                try store.workDraft.requireResolved(for: timer, editor: editor, local: local)
                try input.saveDraft(in: &local, for: timer.id, replacing: editor.saved)
                try WorkHistory.save(timer: timer, form: input, data: &data, local: &local, now: now)
            }
            store.workDraft.finish(timer)
        }
    }
}
