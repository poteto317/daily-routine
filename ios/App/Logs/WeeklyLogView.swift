import SwiftUI

private struct WeeklyTarget {
    let monday: String
    let original: LogEntry?
}

struct WeeklyLogView: View {
    @Environment(DailyStore.self) private var store
    @State private var chosen: String?
    @State private var editor: LogEditorItem<WeeklyTarget>?

    private var current: String { LogCalendar.monday(store.today) ?? store.today }
    private var monday: String { editor?.draft.monday ?? min(chosen ?? current, current) }

    var body: some View {
        let history = DailyRecords.history(.weekly, in: store.data)
        let entries = history.entries
        ScrollViewReader { proxy in
            DailyPage("週ごとの業務日誌", systemImage: "calendar.badge.clock",
                      subtitle: "月曜から日曜まで、週ごとに振り返りを記録") {
                LogFormatNotice(days: history.invalidDays)
                LogColumns {
                    selectedWeek(entries.first { $0.day == monday })
                        .id("weekly.selected")
                } right: {
                    DailySection("これまでの業務日誌", systemImage: "books.vertical.fill", tint: DailyTheme.teal) {
                        if entries.isEmpty { Text("保存した日誌がここに並びます。").foregroundStyle(DailyTheme.caption) }
                        LazyVStack(alignment: .leading, spacing: 12) {
                            ForEach(entries, id: \.day) { entry in
                                let week = LogText.day(entry.day) + "開始の週"
                                Text(week).font(.headline)
                                Text(verbatim: entry.text("content")).lineLimit(3).foregroundStyle(DailyTheme.caption)
                                RecordActions {
                                    if entry.day == monday {
                                        Label("表示中", systemImage: "checkmark.circle.fill").foregroundStyle(DailyTheme.teal)
                                    } else if entry.day > current {
                                        Text("未来の週").foregroundStyle(DailyTheme.caption)
                                    } else {
                                        Button("開く", systemImage: "book") {
                                            show(entry.day)
                                            proxy.scrollTo("weekly.selected", anchor: .top)
                                        }
                                        .buttonStyle(.bordered)
                                        .accessibilityLabel("\(week)を開く")
                                    }
                                    DeleteRecordButton("\(week)の業務日誌") {
                                        try await store.edit { try DailyRecords.delete(entry, in: &$0) }
                                    }
                                }
                                if entry.day != entries.last?.day { Divider() }
                            }
                        }
                    }
                }
            }
            .sheet(item: $editor) { item in
                WeeklyEditor(target: item.draft) { day in
                    chosen = day == current ? nil : day
                }
            }
        }
    }

    private func selectedWeek(_ entry: LogEntry?) -> some View {
        let week = LogText.day(monday) + "開始の週"
        return DailySection(week, systemImage: "calendar") {
            Text(LogText.week(monday)).foregroundStyle(DailyTheme.caption)
            ViewThatFits(in: .horizontal) {
                HStack {
                    step(-7)
                    Spacer(minLength: 4)
                    thisWeek
                    Spacer(minLength: 4)
                    step(7)
                }
                .fixedSize(horizontal: true, vertical: false)
                VStack(alignment: .leading) {
                    step(-7)
                    thisWeek
                    step(7)
                }
            }
            .buttonStyle(.bordered)
            .disabled(editor != nil)
            Divider()
            if let entry {
                Text(verbatim: entry.text("content")).textSelection(.enabled)
                LogTimestamps(entry: entry)
                LogActions(entry: entry, target: "\(week)の業務日誌") { open(entry) }
            } else {
                Text("この週の日誌はまだありません。").foregroundStyle(DailyTheme.caption)
                LogAddButton(title: "業務日誌を書く", identifier: "weekly.add") { open(nil) }
            }
        }
    }

    private var thisWeek: some View {
        Button("今週") { show(current) }
            .disabled(monday == current)
            .frame(minHeight: 44)
            .accessibilityIdentifier("weekly.current")
    }

    private func step(_ amount: Int) -> some View {
        let next = LogCalendar.shiftDay(monday, by: amount)
        return Button {
            if let next { show(next) }
        } label: {
            HStack(spacing: 4) {
                if amount < 0 { Image(systemName: "chevron.left") }
                Text(amount < 0 ? "前の週" : "次の週")
                if amount > 0 { Image(systemName: "chevron.right") }
            }
            .frame(minHeight: 30)
        }
        .disabled(next == nil || (amount > 0 && monday >= current))
        .accessibilityIdentifier(amount < 0 ? "weekly.previous" : "weekly.next")
    }

    private func show(_ day: String) {
        guard editor == nil, day <= current else { return }
        chosen = day == current ? nil : day
    }

    private func open(_ original: LogEntry?) {
        editor = LogEditorItem(WeeklyTarget(monday: monday, original: original))
    }
}

private struct WeeklyEditor: View {
    @Environment(DailyStore.self) private var store
    let target: WeeklyTarget
    let saved: (String) -> Void
    @State private var content: String

    init(target: WeeklyTarget, saved: @escaping (String) -> Void) {
        self.target = target
        self.saved = saved
        _content = State(initialValue: target.original?.text("content") ?? "")
    }

    var body: some View {
        let changed = content != (target.original?.text("content") ?? "")
        RecordEditor("業務日誌", isDirty: changed,
                     canSave: changed && !content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                     save: save) {
            Section {
                Text(LogText.week(target.monday)).font(.subheadline).foregroundStyle(DailyTheme.caption)
                TextField("本文", text: $content, axis: .vertical)
                    .lineLimit(10...30)
                    .accessibilityIdentifier("weekly.content")
            } header: {
                Text("\(LogText.day(target.monday))開始の週")
            } footer: {
                Text("今週の成果や課題、来週の予定などを記録できます。")
            }
        }
    }

    private func save() async throws {
        let now = Date()
        store.refreshClock(now)
        let text = content
        try await store.edit {
            try DailyRecords.saveWeekly(in: &$0, monday: target.monday, content: text,
                                        original: target.original, now: now)
        }
        saved(target.monday)
    }
}
