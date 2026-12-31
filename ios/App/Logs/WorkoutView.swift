import SwiftUI

struct WorkoutView: View {
    @Environment(DailyStore.self) private var store
    @State private var editor: LogEditorItem<WorkoutDraft>?
    @State private var filter = WorkoutFilter()
    @State private var filtering = false

    var body: some View {
        let history = DailyRecords.history(.workout, in: store.data)
        let entries = history.entries
        let rows = filtering ? entries.filter(filter.matches) : entries
        let groups = Dictionary(grouping: rows, by: \.day)
        DailyPage("運動記録", systemImage: "figure.strengthtraining.traditional",
                  subtitle: LogText.day(store.today), tint: DailyTheme.warm) {
            LogFormatNotice(days: history.invalidDays)
            DailySection("筋トレ・ランニング", systemImage: "dumbbell.fill", tint: DailyTheme.warm) {
                LogAddButton(title: "運動を記録", identifier: "workout.add") {
                    editor = LogEditorItem(WorkoutDraft(original: nil, today: JST.day(Date())))
                }
                Label("種目の追加や変更は設定の「運動の種目」から行えます。", systemImage: "gearshape")
                    .font(.subheadline).foregroundStyle(DailyTheme.caption)
            }
            DailySection("記録履歴（\(groups.count)日・\(rows.count)件）", systemImage: "calendar") {
                if !entries.isEmpty {
                    Button(filtering ? "絞り込みを解除" : "履歴を絞り込む", systemImage: "line.3.horizontal.decrease.circle") {
                        filtering.toggle()
                        if !filtering { filter = WorkoutFilter() }
                    }
                    .frame(minHeight: 44)
                }
                if filtering { filters }
                if rows.isEmpty {
                    Text(filtering ? "一致する記録はありません。" : "まだ運動の記録はありません。")
                        .foregroundStyle(DailyTheme.caption)
                }
                LazyVStack(alignment: .leading, spacing: 18) {
                    ForEach(groups.keys.sorted(by: >), id: \.self) { day in
                        dayGroup(day, entries: groups[day] ?? [])
                    }
                }
            }
        }
        .sheet(item: $editor) { item in WorkoutEditor(initial: item.draft) }
    }

    private var filters: some View {
        VStack(alignment: .leading, spacing: 12) {
            LogChoice(title: "運動の種類", options: ["", "strength", "running"],
                      names: ["": "すべて", "strength": "筋トレ", "running": "ランニング"], value: $filter.label)
            TextField("種目名で検索", text: $filter.query)
                .textFieldStyle(.roundedBorder)
                .frame(minHeight: 44)
                .accessibilityIdentifier("workout.search")
            Toggle("日付を指定", isOn: Binding(
                get: { filter.day != nil },
                set: { filter.day = $0 ? store.today : nil }
            ))
            if let day = filter.day {
                RecordDatePicker(day: Binding(get: { day }, set: { filter.day = $0 }))
            }
        }
    }

    private func dayGroup(_ day: String, entries: [LogEntry]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(LogText.day(day)).font(.headline)
                .padding(.horizontal, 12).padding(.vertical, 8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .foregroundStyle(DailyTheme.blue)
                .background(DailyTheme.blue.opacity(0.1), in: .rect(cornerRadius: 12))
                .accessibilityAddTraits(.isHeader)
            ForEach(entries.indices, id: \.self) { index in
                let entry = entries[index]
                let label = entry.text("label")
                let name = entry.text("exerciseName")
                let summary = WorkoutInput.summary(entry.value)
                if index > 0 { Divider() }
                VStack(alignment: .leading, spacing: 6) {
                    Label(WorkoutExercises.labels[label] ?? "運動", systemImage: label == "running" ? "figure.run" : "dumbbell.fill")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(label == "running" ? DailyTheme.teal : DailyTheme.warm)
                    Text(verbatim: name).font(.headline)
                    Text(summary).font(.title3.weight(.semibold)).foregroundStyle(DailyTheme.blue)
                    LogTimestamps(entry: entry)
                    LogActions(entry: entry, target: "\(LogText.day(day))の\(name)（\(summary)）") {
                        editor = LogEditorItem(WorkoutDraft(original: entry, today: store.today))
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

private struct WorkoutFilter {
    var label = ""
    var day: String?
    var query = ""

    func matches(_ entry: LogEntry) -> Bool {
        let term = query.trimmingCharacters(in: .whitespacesAndNewlines)
        return (label.isEmpty || label == entry.text("label")) && (day == nil || day == entry.day)
            && (term.isEmpty || entry.text("exerciseName").localizedCaseInsensitiveContains(term))
    }
}
