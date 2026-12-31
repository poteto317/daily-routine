import SwiftUI

struct WorkHistoryView: View {
    @Environment(DailyStore.self) private var store
    @State private var selected: String?
    @State private var period = WorkPeriod.day
    @State private var search = ""
    @State private var limit = 20
    @State private var editor: WorkRecord?
    let book: WorkBook

    var body: some View {
        let day = selected ?? store.today
        let rows = book.records(day: day, period: period, query: search)
        DailySection("作業履歴", systemImage: "clock.arrow.circlepath") {
            filters(day)
            if !book.invalidDays.isEmpty {
                Label("日付や内容を読み取れない記録、識別子が重複した記録は表示・集計から除いています。",
                      systemImage: "exclamationmark.triangle")
                    .font(.footnote).foregroundStyle(DailyTheme.warm)
            }
            if rows.isEmpty {
                Text(search.isEmpty ? "この期間に作業記録はありません。" : "条件に合う記録はありません。")
                    .foregroundStyle(DailyTheme.caption)
            } else {
                let stats = WorkStats(rows.map(\.value))
                Text("\(rows.count) セッション　合計 \(TimerText.total(rows))")
                    .font(.headline).foregroundStyle(DailyTheme.teal)
                Text("平均 \(TimerText.work(Int(stats.averageDuration.rounded())))　最短 \(TimerText.work(Int(stats.bestDuration)))")
                    .font(.subheadline).foregroundStyle(DailyTheme.caption)
                LazyVStack(alignment: .leading, spacing: 16) {
                    ForEach(rows.prefix(limit)) { record in
                        Divider()
                        WorkHistoryRow(record: record, stats: book.stats[record.templateID]) { editor = record }
                    }
                }
                if rows.count > limit {
                    Button("さらに表示", systemImage: "chevron.down") { limit += 20 }
                        .buttonStyle(.bordered).controlSize(.large)
                }
            }
        }
        .onChange(of: [day, period.rawValue, search]) { limit = 20 }
        .sheet(item: $editor) { WorkHistoryEditor(record: $0, book: book) }
    }

    @ViewBuilder
    private func filters(_ day: String) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack {
                periodPicker
                Spacer(minLength: 8)
                Text(periodName(day)).font(.subheadline)
                todayButton
            }
            .fixedSize(horizontal: true, vertical: false)
            VStack(alignment: .leading, spacing: 8) {
                periodPicker
                Text(periodName(day)).font(.subheadline)
                todayButton
            }
        }
        if period != .all {
            RecordDatePicker("集計の基準日", day: Binding(
                get: { selected ?? store.today },
                set: { selected = $0 == store.today ? nil : $0 }
            ))
        }
        HStack {
            TextField("作業名・メモを検索", text: $search)
                .textFieldStyle(.roundedBorder)
                .frame(minHeight: 44)
                .accessibilityIdentifier("work.history.search")
            if !search.isEmpty {
                Button { search = "" } label: {
                    Image(systemName: "xmark.circle.fill").frame(width: 44, height: 44)
                }
                .accessibilityLabel("検索をクリア")
            }
        }
    }

    private var periodPicker: some View {
        Picker("集計期間", selection: $period) {
            ForEach(WorkPeriod.allCases, id: \.self) { item in
                Text(item.rawValue).tag(item)
            }
        }
        .pickerStyle(.menu)
        .frame(minHeight: 44)
        .accessibilityIdentifier("work.history.period")
    }

    private func periodName(_ day: String) -> String {
        switch period {
        case .day: selected == nil ? "今日の記録" : LogText.day(day)
        case .week: LogText.week(LogCalendar.monday(day) ?? day)
        case .month: LogText.month(String(day.prefix(7)))
        case .all: "すべての記録"
        }
    }

    @ViewBuilder
    private var todayButton: some View {
        if selected != nil || period != .day {
            Button("今日に戻る") {
                selected = nil
                period = .day
            }
                .frame(minHeight: 44)
        }
    }
}

private struct WorkHistoryRow: View {
    @Environment(DailyStore.self) private var store
    let record: WorkRecord
    let stats: WorkStats?
    let edit: () -> Void

    var body: some View {
        let mood = record.form.mood
        let target = "\(LogText.day(record.day)) \(TimerText.timeRange(record))の「\(record.form.name)」"
        VStack(alignment: .leading, spacing: 8) {
            Text(verbatim: record.form.name).font(.headline)
            Text("\(LogText.day(record.day))　\(TimerText.timeRange(record))")
                .font(.footnote).foregroundStyle(DailyTheme.caption)
            RecordActions {
                Text(record.duration.map(TimerText.work) ?? "未完了")
                    .font(.title3.bold()).foregroundStyle(DailyTheme.blue)
                Text("\(mood.emoji) \(mood.label)").accessibilityLabel(mood.label)
                if let stats {
                    if stats.isNewRecord(record.value) {
                        Label("新記録", systemImage: "trophy.fill").foregroundStyle(DailyTheme.warm)
                    } else if stats.isImprovement(record.value) {
                        Label("改善", systemImage: "arrow.up.right").foregroundStyle(DailyTheme.teal)
                    }
                }
            }
            if let stats, stats.count > 1 {
                Text("同じ作業　" + TimerText.summary(stats)).font(.footnote).foregroundStyle(DailyTheme.caption)
            }
            if !record.form.notes.isEmpty { Text(verbatim: record.form.notes).font(.subheadline) }
            RecordActions {
                Button("編集", systemImage: "pencil", action: edit)
                    .buttonStyle(.bordered).accessibilityLabel("\(target)を編集")
                DeleteRecordButton(target, message: "この1件を削除し、合計と統計を更新します。作業名の候補は残ります。") {
                    try await store.edit { try WorkHistory.delete(day: record.day, original: record.value, data: &$0) }
                }
            }
        }
    }
}

struct WorkHistoryEditor: View {
    @Environment(DailyStore.self) private var store
    @State private var form: WorkForm
    @State private var duration: String
    let record: WorkRecord
    let book: WorkBook

    init(record: WorkRecord, book: WorkBook) {
        self.record = record
        self.book = book
        _form = State(initialValue: record.form)
        _duration = State(initialValue: record.duration.map(String.init) ?? "")
    }

    private var seconds: Int? {
        let cleaned = duration.trimmingCharacters(in: .whitespacesAndNewlines)
            .applyingTransform(.fullwidthToHalfwidth, reverse: false) ?? duration
        guard cleaned.utf8.allSatisfy({ (48...57).contains($0) }),
              let result = Int(cleaned), WorkHistory.durationRange.contains(result) else { return nil }
        return result
    }

    var body: some View {
        let changed = form != record.form || duration != (record.duration.map(String.init) ?? "")
        let valid = seconds != nil || (duration.isEmpty && record.duration == nil)
        RecordEditor("記録の編集", isDirty: changed, canSave: changed && valid && !form.title.isEmpty, save: save) {
            Section {
                Text(TimerText.timeRange(record))
                VStack(alignment: .leading, spacing: 8) {
                    Text("作業時間（秒）").font(.headline)
                    TextField("作業時間（秒）", text: $duration)
                        .keyboardType(.numberPad)
                        .textFieldStyle(.roundedBorder)
                        .frame(minHeight: 44)
                        .accessibilityIdentifier("work.edit.duration")
                }
                if !valid { Text(TimerIssue.duration.localizedDescription).foregroundStyle(DailyTheme.warm) }
                if let seconds { Text(TimerText.work(seconds)).monospacedDigit() }
            } header: {
                Text(LogText.day(record.day))
            } footer: {
                Text("作業時間を修正しても元の開始・停止時刻は残ります。")
            }
            Section { WorkFormFields(form: $form, book: book, currentSeconds: nil) }
        }
    }

    private func save() async throws {
        let input = form
        let value = seconds
        let now = Date()
        try await store.edit { data in
            try WorkHistory.update(day: record.day, original: record.value, form: input, duration: value, data: &data, now: now)
        }
    }
}
