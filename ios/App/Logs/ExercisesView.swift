import SwiftUI

private struct ExerciseTarget {
    let label: String
    let previous: J?
}

/// 設定の「運動の種目」から開く。組み込みの種目は変更した分だけを同期する。
struct ExercisesView: View {
    @Environment(DailyStore.self) private var store
    @State private var label = "strength"
    @State private var editor: LogEditorItem<ExerciseTarget>?

    var body: some View {
        let options = WorkoutExercises.merged(store.data["workoutExercises"].items)
            .filter { $0["label"].string == label }
        DailyPage("運動の種目", systemImage: "list.bullet.clipboard.fill",
                  subtitle: "種目を変更しても、過去の記録には当時の名前が残ります。") {
            DailySection("種目を管理", systemImage: "slider.horizontal.3") {
                LogChoice(title: "運動の種類", options: ["strength", "running"], names: WorkoutExercises.labels, value: $label)
                    .accessibilityIdentifier("exercise.label")
                LogAddButton(title: "種目を追加", identifier: "exercise.add") { open(nil) }
            }
            DailySection("\(WorkoutExercises.labels[label] ?? "運動")（\(options.count)件）",
                         systemImage: label == "strength" ? "dumbbell.fill" : "figure.run", tint: DailyTheme.teal) {
                if options.isEmpty { Text("種目がありません。種目を追加してください。").foregroundStyle(DailyTheme.caption) }
                LazyVStack(alignment: .leading, spacing: 12) {
                    ForEach(options.indices, id: \.self) { index in
                        let item = options[index]
                        let name = item["name"].string ?? ""
                        if index > 0 { Divider() }
                        VStack(alignment: .leading, spacing: 6) {
                            Text(WorkoutExercises.isDefault(item) ? "初期種目" : "追加した種目")
                                .font(.caption.weight(.semibold)).foregroundStyle(DailyTheme.teal)
                            Text(verbatim: name).font(.headline).fixedSize(horizontal: false, vertical: true)
                            RecordActions {
                                Button("名前を変更", systemImage: "pencil") { open(item) }
                                    .buttonStyle(.bordered)
                                    .accessibilityLabel("\(name)の名前を変更")
                                DeleteRecordButton(name, message: "種目の一覧から削除します。過去の運動記録は残ります。") {
                                    try await store.edit { try WorkoutExercises.remove(in: &$0, target: item, now: Date()) }
                                }
                            }
                            .id(item["id"].string)
                        }
                    }
                }
            }
        }
        .sheet(item: $editor) { item in ExerciseEditor(target: item.draft) }
    }

    private func open(_ previous: J?) {
        editor = LogEditorItem(ExerciseTarget(label: label, previous: previous))
    }
}

private struct ExerciseEditor: View {
    @Environment(DailyStore.self) private var store
    let target: ExerciseTarget
    @State private var name: String

    init(target: ExerciseTarget) {
        self.target = target
        _name = State(initialValue: target.previous?["name"].string ?? "")
    }

    var body: some View {
        let text = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let changed = name != (target.previous?["name"].string ?? "")
        RecordEditor(target.previous == nil ? "種目を追加" : "名前を変更", isDirty: changed,
                     canSave: (1...100).contains(text.utf16.count) && text != target.previous?["name"].string,
                     save: save) {
            Section {
                TextField("種目名", text: $name, axis: .vertical)
                    .lineLimit(1...5).frame(minHeight: 44)
                    .accessibilityIdentifier("exercise.name")
            } header: {
                Text(WorkoutExercises.labels[target.label] ?? "運動の種類")
            } footer: {
                VStack(alignment: .leading, spacing: 4) {
                    Text("同じ種類で重複しない名前を入力してください。")
                    Text("\(text.utf16.count) / 100文字")
                        .foregroundStyle(text.utf16.count > 100 ? DailyTheme.warm : Color.secondary)
                }
            }
        }
    }

    private func save() async throws {
        let value = name
        try await store.edit {
            try WorkoutExercises.save(in: &$0, label: target.label, name: value, previous: target.previous, now: Date())
        }
    }
}
