import SwiftUI

struct WeightView: View {
    @Environment(DailyStore.self) private var store
    @State private var editor: LogEditorItem<WeightDraft>?
    @State private var limit = 30

    var body: some View {
        let history = DailyRecords.history(.weight, in: store.data)
        let points = WeightPoint.series(records: history.entries)
        let current = points.first { $0.day == store.today }
        DailyPage("体重記録", systemImage: "scalemass.fill", subtitle: LogText.day(store.today), tint: DailyTheme.teal) {
            LogColumns {
                DailySection("今日の体重", systemImage: "sun.max.fill", tint: DailyTheme.warm) {
                    if history.isInvalid(store.today) {
                        LogFormatNotice(days: [store.today])
                    } else if let current {
                        detail(current, followsToday: true)
                    } else {
                        Text("今日の記録はまだありません。").foregroundStyle(DailyTheme.caption)
                        LogAddButton(title: "体重を記録", identifier: "weight.add") {
                            editor = LogEditorItem(WeightDraft(original: nil))
                        }
                    }
                }
            } right: {
                if !points.isEmpty { WeightTrendView(points: points) }
            }
            DailySection("記録履歴（\(points.count)件）", systemImage: "clock.arrow.circlepath") {
                LogFormatNotice(days: history.invalidDays.subtracting([store.today]))
                if points.isEmpty && history.invalidDays.isEmpty {
                    Text("体重を記録すると推移と前回比を確認できます。").foregroundStyle(DailyTheme.caption)
                }
                LazyVStack(alignment: .leading, spacing: 16) {
                    ForEach(points.prefix(limit)) { point in
                        VStack(alignment: .leading, spacing: 8) {
                            if point.day != points.first?.day { Divider().padding(.bottom, 8) }
                            Text(LogText.day(point.day)).font(.headline)
                            detail(point, followsToday: false)
                        }
                    }
                }
                if limit < points.count {
                    Button("さらに表示", systemImage: "chevron.down") { limit += 30 }
                        .frame(minHeight: 44)
                }
            }
        }
        .sheet(item: $editor) { item in WeightEditor(initial: item.draft) }
    }

    @ViewBuilder
    private func detail(_ point: WeightPoint, followsToday: Bool) -> some View {
        RecordActions {
            Text(LogText.kg(point.kg))
                .font(followsToday ? .largeTitle.bold() : .title2.bold())
                .foregroundStyle(DailyTheme.teal)
            if let change = point.change {
                let delta = abs(change) < 0.05 ? 0 : change
                Label("前回比 \(LogText.change(delta))",
                      systemImage: delta > 0 ? "arrow.up.right" : delta < 0 ? "arrow.down.right" : "equal")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(delta > 0 ? DailyTheme.warm : delta < 0 ? DailyTheme.teal : Color.secondary)
            }
        }
        if !point.entry.text("notes").isEmpty { Text(verbatim: point.entry.text("notes")) }
        LogTimestamps(entry: point.entry)
        LogActions(entry: point.entry, target: "\(LogText.day(point.day))の体重記録") {
            editor = LogEditorItem(WeightDraft(original: point.entry, followsToday: followsToday))
        }
    }
}

struct WeightEditor: View {
    @Environment(DailyStore.self) private var store
    let initial: WeightDraft
    @State private var draft: WeightDraft

    init(initial: WeightDraft) {
        self.initial = initial
        _draft = State(initialValue: initial)
    }

    var body: some View {
        let day = draft.day(today: store.today)
        let valid = (try? LogNumbers.positive(draft.weight, field: "体重")) != nil
        let blocked = DailyRecords.invalidWeight(on: day, in: store.data)
        RecordEditor("体重記録", isDirty: draft != initial, canSave: valid && !blocked && draft != initial, save: save) {
            if blocked { LogFormatNotice(days: [day]) }
            Section {
                LogNumberField(title: "体重（kg）", value: $draft.weight, example: "62.5", identifier: "weight.kg")
                if !draft.weight.isEmpty && !valid {
                    Text("体重は0より大きい数値で入力してください。").foregroundStyle(DailyTheme.warm)
                }
                TextField("メモ（任意）", text: $draft.notes, axis: .vertical)
                    .lineLimit(2...10)
                    .accessibilityIdentifier("weight.notes")
            } header: {
                Text(LogText.day(day))
            } footer: {
                if draft.followsToday {
                    Text("保存した日の体重として記録します。過去の記録は履歴から編集できます。")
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
