import SwiftUI

struct PresetEditor: View {
    @Environment(DailyStore.self) private var store
    @State private var name: String
    @State private var detail: String
    @State private var day: Int?
    private let rows: [RoutineRow]
    private let preset: J?

    init(rows: [RoutineRow], preset: J? = nil) {
        self.rows = rows
        self.preset = preset
        _name = State(initialValue: preset?["name"].string ?? "")
        _detail = State(initialValue: preset?["description"].string ?? "")
    }

    private var source: [RoutineRow]? {
        day.map { index in rows.filter { $0.day == index } }
    }

    private var dirty: Bool {
        day != nil || name != (preset?["name"].string ?? "") || detail != (preset?["description"].string ?? "")
    }

    var body: some View {
        let available = Set(rows.map(\.day))
        let preview = source?.sorted { $0.start < $1.start }.map(\.json) ?? preset.map(Presets.templates) ?? []
        let valid = !preview.isEmpty && preview.allSatisfy(Presets.valid)
        let canSave = !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && valid && dirty
        RecordEditor(preset == nil ? "新しいプリセット" : "プリセットを編集",
                     isDirty: dirty, canSave: canSave, save: save) {
            Section {
                TextField("プリセット名（必須）", text: $name, axis: .vertical)
                    .accessibilityIdentifier("preset.name")
                TextField("説明（任意）", text: $detail, axis: .vertical)
                    .lineLimit(2...6).accessibilityIdentifier("preset.description")
            }
            Section {
                if available.isEmpty {
                    Text("登録済みの曜日がありません。")
                } else {
                    RoutineDayPicker(selected: day.map { [$0] } ?? [],
                                     unavailable: Set(Schedule.dayNames.indices).subtracting(available)) { day = $0 }
                }
                if preset != nil && day != nil {
                    Button("保存済みの内容に戻す") { day = nil }.frame(minHeight: 44)
                }
            } header: {
                Text("元にする曜日・祝日")
            } footer: {
                Text(preset != nil && day == nil
                     ? "保存済みの内容を使います。曜日を選ぶとその曜日の予定で更新します。"
                     : "登録済みの曜日を1つ選んでください。完了状態と週間目標は含みません。")
            }
            if valid {
                Section("保存する予定　\(preview.count)件") { PresetPreview(values: preview) }
            } else if day != nil {
                Text("予定の内容に不備があります。ルーティンの入力内容を確認してください。")
                    .foregroundStyle(DailyTheme.warm)
            }
        }
    }

    private func save() async throws {
        let selected = source
        try await store.edit { data in
            try Presets.save(&data, on: store.today, name: name, detail: detail, source: selected, preset: preset)
        }
    }
}

struct PresetApplyView: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var days: Set<Int> = []
    @State private var action = RoutineAction()
    @State private var confirming: Review?
    let preset: J

    private struct Review {
        let days: Set<Int>
        let targets: [RoutineRow]
        let date: String
        let checked: Set<String>

        var affected: String {
            Set(targets.map(\.day)).sorted().map(Schedule.dayLabel).joined(separator: "・")
        }
    }

    var body: some View {
        let templates = Presets.templates(preset)
        let rows = try? Schedule.rows(store.data, on: store.today)
        let targets = (rows ?? []).filter { days.contains($0.day) }
        let checked = RoutineProgress.completed(store.data, on: store.today).intersection(targets.map(\.id))
        let valid = rows != nil && store.data["presets"].items.contains(preset)
        NavigationStack {
            Form {
                Section {
                    Text(preset["name"].string ?? "").font(.headline)
                    RoutineDayPicker(selected: days) { days.formSymmetricDifference([$0]) }
                } header: {
                    Text("適用する曜日・祝日（複数選択可）")
                } footer: {
                    Text("選んだ曜日の予定をすべて置き換えます。他の曜日と過去の履歴は残ります。")
                }
                if !valid {
                    Label("内容が変更されました。プリセットを開き直してください。", systemImage: "exclamationmark.triangle")
                        .foregroundStyle(DailyTheme.warm)
                } else if !targets.isEmpty {
                    Section {
                        ForEach(targets) { row in
                            Text("\(Schedule.dayLabel(row.day))  \(row.start)  \(row.title)")
                        }
                        if !checked.isEmpty { Text("今日のチェックも\(checked.count)件消えます。") }
                    } header: {
                        Text("置き換える予定　\(targets.count)件").foregroundStyle(DailyTheme.warm)
                    }
                }
                Section("各曜日に追加する予定　\(templates.count)件") {
                    PresetPreview(values: templates)
                }
            }
            .navigationTitle("曜日に適用")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("戻る") { dismiss() }.keyboardShortcut(.cancelAction)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("適用") {
                        let review = Review(days: days, targets: targets, date: store.today, checked: checked)
                        if targets.isEmpty { apply(review) } else { confirming = review }
                    }
                    .disabled(days.isEmpty || !valid || templates.isEmpty)
                    .accessibilityIdentifier("preset.apply.confirm")
                }
            }
            .confirmationDialog("予定を置き換えますか？", isPresented: .init(
                get: { confirming != nil }, set: { if !$0 { confirming = nil } }
            ), titleVisibility: .visible, presenting: confirming) { review in
                Button("置き換える", role: .destructive) { apply(review) }
                Button("キャンセル", role: .cancel) {}
            } message: { review in
                Text("\(review.affected)の予定\(review.targets.count)件と今日のチェック\(review.checked.count)件が消えます。過去の履歴は残ります。")
            }
        }
        .interactiveDismissDisabled(action.busy)
        .modifier(DraftProtection(editing: !days.isEmpty || action.busy))
        .routineFeedback(action)
    }

    private func apply(_ review: Review) {
        action.run {
            try await store.edit { data in
                let checks = RoutineProgress.completed(data, on: review.date).intersection(review.targets.map(\.id))
                guard store.today == review.date, checks == review.checked else { throw RoutineIssue.changed }
                try Presets.apply(&data, on: review.date, preset: preset, days: review.days, expected: review.targets)
            }
            dismiss()
        }
    }
}
