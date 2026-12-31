import SwiftUI

struct RoutineEditor: View {
    @Environment(DailyStore.self) private var store
    @State private var draft: RoutineDraft
    @State private var whole = false
    @FocusState private var enteringNumber: String?
    private let initial: RoutineDraft
    private let target: RoutineTarget?
    private let saved: (RoutineDraft) -> Void

    init(draft: RoutineDraft, target: RoutineTarget? = nil, saved: @escaping (RoutineDraft) -> Void = { _ in }) {
        self.initial = draft
        self.target = target
        self.saved = saved
        _draft = State(initialValue: draft)
    }

    var body: some View {
        let rows = try? Schedule.rows(store.data, on: store.today)
        let excluded = Set(target?.targets(whole).map(\.id) ?? [])
        let others = (rows ?? []).filter { !excluded.contains($0.id) }
        let problem = rows == nil ? RoutineIssue.malformed.message : draft.problem(in: others, group: target?.row.group)
        let stale = target.map { selected in (try? selected.check(in: rows ?? [])) == nil } ?? false
        let changed = initial != draft || whole
        RecordEditor(target == nil ? "新しいルーティン" : "ルーティンを編集",
                     isDirty: changed, canSave: !stale && problem == nil && (target == nil || changed),
                     save: save) {
            if stale {
                Label(RoutineIssue.changed.message, systemImage: "exclamationmark.triangle").foregroundStyle(RoutinePalette.red)
            }
            if let target, target.members.count > 1 { scope(target) }
            Section {
                TextField("タイトル（必須）", text: $draft.title, axis: .vertical)
                    .lineLimit(1...4)
                    .accessibilityIdentifier("routine.title")
                Picker("カテゴリ", selection: $draft.category) {
                    ForEach(RoutineCategory.allCases, id: \.self) { category in
                        Label(category.label, systemImage: category.symbol).tag(category)
                    }
                }
                .accessibilityIdentifier("routine.category")
            }
            .toolbar {
                ToolbarItemGroup(placement: .keyboard) {
                    if enteringNumber != nil {
                        Spacer()
                        Button("完了") { enteringNumber = nil }
                    }
                }
            }
            daySection
            timeSection(others)
            Section("目標と通知") {
                Picker("週間目標", selection: $draft.goal) {
                    Text("設定なし").tag(Int?.none)
                    ForEach(1...7, id: \.self) { count in
                        Text("週\(count)回").tag(Int?.some(count))
                    }
                }
                .accessibilityIdentifier("routine.goal")
                numberField("通知", value: $draft.notification, hint: "なし", suffix: "分後", id: "routine.notification")
                Text("開始時刻からの分数です。空欄と0は通知しません。")
                    .font(.footnote).foregroundStyle(RoutinePalette.muted)
            }
            Section("説明") {
                TextField("メモを追加（任意）", text: $draft.detail, axis: .vertical)
                    .lineLimit(2...8)
                    .accessibilityIdentifier("routine.description")
            }
            if let problem {
                Label(problem, systemImage: "info.circle")
                    .font(.subheadline)
                    .foregroundStyle(DailyTheme.warm)
            }
        }
        .environment(\.timeZone, JST.calendar.timeZone)
        .environment(\.calendar, JST.calendar)
    }

    private func scope(_ target: RoutineTarget) -> some View {
        Section {
            Picker("編集する範囲", selection: $whole) {
                Text("この曜日だけ").tag(false)
                Text("グループ全体").tag(true)
            }
            .onChange(of: whole) {
                draft.days = Set(target.targets(whole).map(\.day))
            }
            .accessibilityIdentifier("routine.scope")
            if whole {
                ForEach(target.members) { member in
                    Text("\(Schedule.dayLabel(member.day))　\(member.start)　\(member.title)")
                        .font(.subheadline).foregroundStyle(RoutinePalette.muted)
                }
            }
        } footer: {
            Text(whole ? "全曜日をこの内容に統一します。選択を外した曜日の予定はなくなります。"
                       : "週間目標はグループで共有します。登録済みの曜日を変えるには「グループ全体」を選んでください。")
        }
    }

    private var daySection: some View {
        let reserved = Set((target?.members ?? []).filter { !whole && $0.id != target?.id }.map(\.day))
        let holiday = Schedule.holiday
        let description = draft.days == [holiday] ? "祝日のみ" : (draft.days.contains(holiday) ? "祝日を含む" : "祝日を除く")
        return Section {
            RoutineDayPicker(selected: draft.days, unavailable: reserved) { day in
                draft.days.formSymmetricDifference([day])
            }
            ViewThatFits(in: .horizontal) {
                HStack { Text(description).fixedSize(); Spacer(); shortcuts(reserved).fixedSize() }
                VStack(alignment: .leading) { Text(description); shortcuts(reserved) }
            }
            .font(.subheadline)
        } header: {
            Text("曜日・祝日（複数選択可）")
        } footer: {
            Text("祝日には「祝」を選んだ予定だけが表示されます。")
        }
    }

    private func shortcuts(_ reserved: Set<Int>) -> some View {
        Menu {
            Button("月〜金") { draft.days = Set(1...5).subtracting(reserved) }
            Button("土・日") { draft.days = Set([0, 6]).subtracting(reserved) }
            Button("毎日（祝日を含む）") { draft.days = Set(Schedule.dayNames.indices).subtracting(reserved) }
            Button("祝日のみ") { draft.days = [Schedule.holiday] }.disabled(reserved.contains(Schedule.holiday))
            Button("選択を解除") { draft.days.removeAll() }
        } label: {
            Text("まとめて選択").frame(minHeight: 44)
        }
        .buttonStyle(.borderless)
    }

    private func timeSection(_ others: [RoutineRow]) -> some View {
        let conflicts = draft.conflicts(in: others)
        let length = draft.length ?? 0
        let source = others.map(\.json)
        let alternative = Schedule.nextSlot(source, days: draft.days, start: Schedule.minutes(draft.start) ?? 0, duration: length)
            ?? Schedule.nextSlot(source, days: draft.days, start: 0, duration: length)
        return Section("時間") {
            DatePicker("開始時刻", selection: Binding(get: {
                let minutes = Schedule.minutes(draft.start) ?? 0
                return JST.calendar.startOfDay(for: store.now).addingTimeInterval(TimeInterval(minutes * 60))
            }, set: { date in
                draft.start = Schedule.clock(Schedule.minuteOfDay(date))
            }), displayedComponents: [.hourAndMinute])
            .accessibilityIdentifier("routine.start")
            numberField("所要時間", value: $draft.duration, hint: "必須", suffix: "分", id: "routine.duration")
            if let today = Schedule.dayIndex(store.today), draft.days.contains(today),
               let start = Schedule.minutes(draft.start), start < Schedule.minuteOfDay(store.now) {
                Text("今日の \(draft.start) はすでに過ぎています。").font(.footnote).foregroundStyle(DailyTheme.warm)
            }
            if length == 0 {
                Text("1〜1440分で入力してください。").font(.footnote).foregroundStyle(RoutinePalette.red)
            } else if !conflicts.isEmpty {
                Label("予定が重なっています", systemImage: "exclamationmark.triangle.fill")
                    .foregroundStyle(DailyTheme.warm)
                ForEach(conflicts.indices, id: \.self) { index in
                    let row = RoutineRow(json: conflicts[index].routine)
                    Text("\(Schedule.dayLabel(row.day))　\(row.start)　\(row.title)（\(row.duration)分）")
                        .font(.subheadline)
                }
                if let alternative {
                    let earlier = alternative < draft.start || (draft.days.contains(Schedule.dayIndex(store.today) ?? -1)
                        && (Schedule.minutes(alternative) ?? Schedule.minutesPerDay) < Schedule.minuteOfDay(store.now))
                    Button(earlier ? "同じ曜日の早い時間（\(alternative)）に変更" : "空いている \(alternative) に変更") {
                        draft.start = alternative
                    }
                    .frame(minHeight: 44)
                    .accessibilityIdentifier("routine.useGap")
                } else {
                    Text("共通の空き時間がありません。曜日か所要時間を見直してください。").font(.footnote)
                }
            }
        }
    }

    private func numberField(_ title: String, value: Binding<String>, hint: String, suffix: String, id: String) -> some View {
        LabeledContent(title) {
            HStack(spacing: 5) {
                TextField(hint, text: value)
                    .multilineTextAlignment(.trailing)
                    .keyboardType(.numberPad)
                    .focused($enteringNumber, equals: id)
                    .accessibilityLabel(title + "（" + suffix + "）")
                    .accessibilityIdentifier(id)
                if !value.wrappedValue.isEmpty { Text(suffix).fixedSize() }
            }
        }
    }

    private func save() async throws {
        let value = draft
        try await store.edit { data in
            try RoutineRecords.save(value, in: &data, on: store.today, editing: target, whole: whole)
        }
        saved(value)
    }
}
