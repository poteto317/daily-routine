import SwiftUI

struct MealView: View {
    @Environment(DailyStore.self) private var store
    @State private var editor: LogEditorItem<MealDraft>?
    @State private var limit = 20

    var body: some View {
        let history = DailyRecords.history(.meal, in: store.data)
        let all = history.entries
        let today = all.filter { $0.day == store.today }.sorted { $0.text("time") < $1.text("time") }
        DailyPage("食事記録", systemImage: "fork.knife", subtitle: LogText.day(store.today), tint: DailyTheme.teal) {
            LogFormatNotice(days: history.invalidDays)
            LogColumns {
                DailySection("今日の食事（\(today.count)件）", systemImage: "sun.max", tint: DailyTheme.teal) {
                    LogAddButton(title: "食事を追加", identifier: "meal.add") { open(nil) }
                        .disabled(history.isInvalid(store.today))
                    if today.isEmpty && !history.isInvalid(store.today) {
                        Text("今日の食事はまだ記録されていません。").foregroundStyle(DailyTheme.caption)
                    }
                    list(today, showDate: false)
                }
            } right: {
                DailySection("最近の記録", systemImage: "clock.arrow.circlepath") {
                    if all.isEmpty { Text("食事を記録するとここに履歴が並びます。").foregroundStyle(DailyTheme.caption) }
                    list(Array(all.prefix(limit)), showDate: true)
                    if limit < all.count {
                        Button("さらに表示", systemImage: "chevron.down") { limit += 20 }
                            .frame(minHeight: 44)
                    }
                }
            }
        }
        .sheet(item: $editor) { item in MealEditor(initial: item.draft) }
    }

    private func open(_ entry: LogEntry?) {
        editor = LogEditorItem(MealDraft(original: entry, now: Date()))
    }

    private func list(_ entries: [LogEntry], showDate: Bool) -> some View {
        LazyVStack(alignment: .leading, spacing: 12) {
            ForEach(entries.indices, id: \.self) { index in
                let entry = entries[index]
                let type = MealDraft.names[entry.text("mealType")] ?? "食事"
                let time = entry.text("time")
                VStack(alignment: .leading, spacing: 8) {
                    if index > 0 { Divider().padding(.bottom, 6) }
                    if showDate { Text(LogText.day(entry.day)).font(.subheadline).foregroundStyle(DailyTheme.caption) }
                    RecordActions {
                        Label(type, systemImage: icon(entry.text("mealType"))).font(.headline)
                            .foregroundStyle(DailyTheme.teal)
                        Text(verbatim: time).font(.headline)
                        if entry.value["calories"].double != nil {
                            Text("\(LogNumbers.text(entry.value["calories"])) kcal").font(.subheadline)
                        }
                    }
                    Text(verbatim: entry.text("description")).font(.body).textSelection(.enabled)
                    if !entry.text("notes").isEmpty {
                        Text("メモ　\(entry.text("notes"))").font(.subheadline).foregroundStyle(DailyTheme.caption)
                    }
                    LogActions(entry: entry, target: "\(LogText.day(entry.day)) \(time)の\(type)") { open(entry) }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private func icon(_ type: String) -> String {
        switch type {
        case "breakfast": "sunrise.fill"
        case "lunch": "sun.max.fill"
        case "dinner": "moon.stars.fill"
        default: "cup.and.saucer.fill"
        }
    }
}

struct MealEditor: View {
    @Environment(DailyStore.self) private var store
    let initial: MealDraft
    @State private var draft: MealDraft

    init(initial: MealDraft) {
        self.initial = initial
        _draft = State(initialValue: initial)
    }

    var body: some View {
        let day = draft.original?.day ?? store.today
        let content = !draft.description.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        let calories = draft.calories.trimmingCharacters(in: .whitespacesAndNewlines)
        let valid = calories.isEmpty || (try? LogNumbers.positive(calories, field: "カロリー", allowZero: true)) != nil
        RecordEditor(draft.original == nil ? "食事を追加" : "食事を編集", isDirty: draft != initial,
                     canSave: draft != initial && content && valid, save: save) {
            Section {
                LogChoice(title: "食事の種類", options: MealDraft.types, names: MealDraft.names, value: $draft.type)
                    .accessibilityIdentifier("meal.type")
                DatePicker("時刻", selection: .init(
                    get: { LogCalendar.atTime(draft.time, on: day) ?? store.now },
                    set: { draft.time = LogCalendar.time($0) }
                ), displayedComponents: .hourAndMinute)
                .environment(\.timeZone, JST.calendar.timeZone)
                .environment(\.calendar, JST.calendar)
                .accessibilityIdentifier("meal.time")
            } header: {
                Text(LogText.day(day))
            } footer: {
                if draft.original == nil { Text("保存した日の食事として記録します。") }
            }
            Section("食事内容") {
                TextField("食べたもの（必須）", text: $draft.description, axis: .vertical)
                    .lineLimit(3...10)
                    .accessibilityIdentifier("meal.description")
                TextField("メモ（任意）", text: $draft.notes, axis: .vertical)
                    .lineLimit(2...10)
                    .accessibilityIdentifier("meal.notes")
                LogNumberField(title: "カロリー（任意・kcal）", value: $draft.calories, example: "480", identifier: "meal.calories")
                if !valid {
                    Text("カロリーは0以上の数値で入力してください。").foregroundStyle(DailyTheme.warm)
                }
            }
        }
    }

    private func save() async throws {
        let now = Date()
        store.refreshClock(now)
        let content = draft
        try await store.edit { try content.save(in: &$0, now: now) }
    }
}
