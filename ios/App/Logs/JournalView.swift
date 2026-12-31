import SwiftUI

struct JournalView: View {
    @Environment(DailyStore.self) private var store
    @State private var editor: LogEditorItem<JournalDraft>?
    @State private var month: String?
    @State private var selected: String?
    @State private var destination: String?

    var body: some View {
        let today = store.today
        let monday = LogCalendar.monday(today) ?? today
        let history = DailyRecords.history(.journal, in: store.data)
        let entries = history.entries
        let recent = entries.filter { $0.day >= monday }
        let previous = entries.filter { $0.day < monday }
        let marked = Set(previous.map(\.day))
        ScrollViewReader { scroll in
            DailyPage("ジャーナル", systemImage: "book.closed.fill", subtitle: LogText.day(today)) {
                LogFormatNotice(days: history.invalidDays)
                DailySection("今日の記録", systemImage: "sun.max.fill", tint: DailyTheme.warm) {
                    if let latest = recent.first(where: { $0.day == today }) {
                        Text(latest.text("title")).font(.title3.bold())
                        Text(latest.text("content")).lineLimit(3)
                        Button("今日の記録を編集", systemImage: "pencil") { open(latest) }
                            .frame(minHeight: 44)
                    } else {
                        Text("今日の出来事や気づきを書き留めましょう。").foregroundStyle(DailyTheme.caption)
                    }
                    LogAddButton(title: "日記を書く", identifier: "journal.add") { open(nil) }
                }
                .id("journal.today")
                LogColumns {
                    DailySection("今週の記録（\(recent.count)件）", systemImage: "calendar") {
                        Text(LogText.week(monday)).font(.subheadline).foregroundStyle(DailyTheme.caption)
                        if recent.isEmpty { Text("今週の日記はまだありません。") }
                        entriesList(recent)
                    }
                    .id("journal.week")
                } right: {
                    DailySection("過去の記録", systemImage: "clock.arrow.circlepath") {
                        Text("今週より前の日記を探せます。印のある日を選んでください。")
                            .font(.subheadline).foregroundStyle(DailyTheme.caption)
                        JournalCalendar(today: today, marked: marked, chosenMonth: $month, selected: $selected)
                        if let selected {
                            entriesList(previous.filter { $0.day == selected })
                        }
                    }
                    .id("journal.earlier")
                }
            }
            .onChange(of: marked) {
                if let selected, !marked.contains(selected) { self.selected = nil }
            }
            .sheet(item: $editor, onDismiss: {
                if let destination {
                    scroll.scrollTo(destination, anchor: .top)
                    self.destination = nil
                }
            }) { item in
                JournalEditor(initial: item.draft) { day in
                    if day < (LogCalendar.monday(store.today) ?? store.today) {
                        month = String(day.prefix(7))
                        selected = day
                        destination = "journal.earlier"
                    } else {
                        destination = "journal.week"
                    }
                }
            }
        }
    }

    private func open(_ entry: LogEntry?) {
        editor = LogEditorItem(JournalDraft(original: entry))
    }

    private func entriesList(_ entries: [LogEntry]) -> some View {
        LazyVStack(alignment: .leading, spacing: 14) {
            ForEach(entries.indices, id: \.self) { index in
                let entry = entries[index]
                let title = entry.text("title").isEmpty ? "無題" : entry.text("title")
                Divider()
                VStack(alignment: .leading, spacing: 8) {
                    Text(LogText.day(entry.day)).font(.subheadline.bold()).foregroundStyle(DailyTheme.blue)
                    Text(verbatim: title).font(.title3.bold()).textSelection(.enabled)
                    if !entry.text("content").isEmpty {
                        Text(verbatim: entry.text("content")).textSelection(.enabled)
                    }
                    LogTimestamps(entry: entry)
                    LogActions(entry: entry, target: "\(LogText.day(entry.day))の「\(title.prefix(40))」") {
                        open(entry)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

struct JournalEditor: View {
    @Environment(DailyStore.self) private var store
    private let initial: JournalDraft
    private let saved: (String) -> Void
    @State private var draft: JournalDraft

    init(initial: JournalDraft, saved: @escaping (String) -> Void) {
        self.initial = initial
        self.saved = saved
        _draft = State(initialValue: initial)
    }

    var body: some View {
        let day = draft.day ?? store.today
        let lower = min(initial.day ?? "1900-01-01", "1900-01-01")
        let upper = max(initial.day ?? store.today, store.today)
        let valid = !(draft.title + draft.content).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        RecordEditor(initial.original == nil ? "日記を書く" : "日記を編集", isDirty: draft != initial,
                     canSave: valid && draft != initial, save: save) {
            Section("記録日") {
                RecordDatePicker(day: .init(get: { day }, set: { draft.day = $0 }),
                                 range: (JST.date(lower) ?? .distantPast)...(JST.date(upper) ?? .distantFuture))
                    .accessibilityIdentifier("journal.date")
                Text(LogText.day(day)).font(.footnote).foregroundStyle(DailyTheme.caption)
            }
            Section {
                TextField("タイトル", text: field(\.title), axis: .vertical)
                    .lineLimit(1...4)
                    .accessibilityIdentifier("journal.title")
                TextField("本文", text: field(\.content), axis: .vertical)
                    .lineLimit(8...30)
                    .accessibilityIdentifier("journal.content")
            } footer: {
                Text("タイトルか本文を入力してください。タイトルが空のときは「無題」で保存します。")
            }
        }
    }

    private func field(_ key: WritableKeyPath<JournalDraft, String>) -> Binding<String> {
        Binding(get: { draft[keyPath: key] }, set: {
            draft.begin(at: Date())
            draft[keyPath: key] = $0
        })
    }

    private func save() async throws {
        let now = Date()
        store.refreshClock(now)
        let content = draft
        try await store.edit { try content.save(in: &$0, now: now) }
        saved(content.day ?? JST.day(now))
    }
}
