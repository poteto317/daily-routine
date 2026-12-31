import SwiftUI

struct WorkoutEditor: View {
    @Environment(DailyStore.self) private var store
    let initial: WorkoutDraft
    @State private var editing: WorkoutEditing
    private var draft: WorkoutDraft { editing.draft }
    @State private var changedOptions = false

    init(initial: WorkoutDraft) {
        self.init(editing: WorkoutEditing(initial))
    }

    init(editing: WorkoutEditing) {
        initial = editing.draft
        _editing = State(initialValue: editing)
    }

    private var options: [J] {
        WorkoutExercises.merged(store.data["workoutExercises"].items)
            .filter { $0["label"].string == draft.input.label }
    }

    private var issue: String? {
        if let selected = draft.selected, !options.contains(selected) { return WorkoutExercises.changed.message }
        do {
            _ = try draft.input.validated(exercises: options, original: draft.original)
            return nil
        } catch { return error.localizedDescription }
    }

    var body: some View {
        let dirty = initial.input != draft.input
        let problem = issue
        RecordEditor(draft.original == nil ? "運動を記録" : "運動記録を編集", isDirty: dirty,
                     canSave: dirty && problem == nil, save: save) {
            Section("運動の種類と日付") {
                if draft.original == nil {
                    LogChoice(title: "運動の種類", options: ["strength", "running"],
                              names: WorkoutExercises.labels, value: .init(
                                get: { draft.input.label },
                                set: { editing.changeLabel($0); changedOptions = false }
                              ))
                        .accessibilityIdentifier("workout.label")
                } else {
                    Text(WorkoutExercises.labels[draft.input.label] ?? "運動")
                }
                RecordDatePicker(day: $editing.draft.input.date,
                                 range: (JST.date("0001-01-01") ?? .distantPast)...(JST.date("9999-12-31") ?? .distantFuture))
                    .accessibilityIdentifier("workout.date")
            }
            Section {
                selectExercise
                if let original = draft.original, let selected = draft.selected,
                   selected["id"] == original.value["exerciseId"], selected["name"] != original.value["exerciseName"],
                   !original.text("exerciseName").isEmpty {
                    Text("同じ種目なので、記録時の名前「\(original.text("exerciseName"))」を残します。")
                        .font(.footnote).foregroundStyle(DailyTheme.caption)
                }
                if changedOptions {
                    Label("種目の一覧が更新されました。選択中の名前を確認してください。",
                          systemImage: "exclamationmark.triangle").foregroundStyle(DailyTheme.warm)
                }
            } header: {
                Text("マシン（種目名）")
            } footer: {
                if options.isEmpty { Text("設定の「運動の種目」から種目を登録できます。") }
            }
            Section {
                photo
            } header: {
                Text("写真から判定")
            } footer: {
                if store.canUseCloud && !store.isAnonymous {
                    Text("日本時間で1日20回まで。判定後は種目を確認してから保存してください。")
                }
            }
            if draft.input.label == "strength" {
                Section("筋トレの記録") {
                    LogNumberField(title: "重量（kg）", value: $editing.draft.input.weightKg, example: "60", identifier: "workout.kg")
                    LogNumberField(title: "回数（回）", value: $editing.draft.input.reps, example: "10", identifier: "workout.reps")
                    Picker("セット数", selection: $editing.draft.input.sets) {
                        Text("指定なし").tag("")
                        ForEach(1...5, id: \.self) { count in Text("\(count)セット").tag(String(count)) }
                        if !draft.input.sets.isEmpty, !(1...5).map(String.init).contains(draft.input.sets) {
                            Text("\(draft.input.sets)セット").tag(draft.input.sets)
                        }
                    }
                    .accessibilityIdentifier("workout.sets")
                }
            } else {
                Section("ランニングの記録") {
                    LogNumberField(title: "消費カロリー（kcal）", value: $editing.draft.input.caloriesBurned,
                                   example: "300", identifier: "workout.calories")
                }
            }
            if let problem {
                Label(problem, systemImage: "info.circle").foregroundStyle(DailyTheme.warm)
            }
        }
        .onChange(of: store.data["workoutExercises"]) {
            editing.cancelPhoto()
            changedOptions = true
        }
        .onChange(of: store.sessionID) { editing.cancelPhoto() }
        .onChange(of: store.isCurrent) { editing.cancelPhoto() }
        .onDisappear { editing.cancelPhoto() }
    }

    private var selectExercise: some View {
        let rows = options
        let selected = draft.selected?["name"].string
        return Menu {
            if let original = draft.original {
                Button("記録時の名前を維持（\(original.text("exerciseName"))）") { select(nil) }
            }
            ForEach(rows.indices, id: \.self) { index in
                let row = rows[index]
                Button { select(row) } label: {
                    if draft.selected == row {
                        Label(row["name"].string ?? "", systemImage: "checkmark")
                    } else {
                        Text(verbatim: row["name"].string ?? "")
                    }
                }
            }
        } label: {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    if selected == nil, draft.original != nil {
                        Text("記録時の名前").font(.caption).foregroundStyle(DailyTheme.caption)
                    }
                    Text(verbatim: selected ?? draft.original?.text("exerciseName") ?? "種目を選択")
                        .font(.headline).multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer()
                Image(systemName: "chevron.up.chevron.down")
            }
            .frame(minHeight: 44)
        }
        .disabled(rows.isEmpty && draft.original == nil)
        .accessibilityIdentifier("workout.exercise")
    }

    @ViewBuilder private var photo: some View {
        let generation = draft.generation
        PhotoInput(.workout(options), flow: editing.photo) { response, sent in
            try editing.draft.identify(response, sent: sent, current: options, generation: generation)
        }
        .id(generation)
        if let candidates = draft.candidates {
            if candidates.isEmpty {
                Text("当てはまる種目がありません。別の写真を使うか、一覧から選んでください。")
                    .foregroundStyle(DailyTheme.caption)
            } else if let first = candidates.first, candidates.count == 1 {
                Label("「\(first["name"].string ?? "")」を選択しました。", systemImage: "checkmark.circle.fill")
                    .foregroundStyle(DailyTheme.teal)
            } else {
                Text("当てはまる種目を選んでください。").font(.headline)
                ForEach(candidates.indices, id: \.self) { index in
                    let candidate = candidates[index]
                    Button {
                        guard generation == draft.generation, draft.candidates?.contains(candidate) == true else { return }
                        select(candidate)
                    } label: {
                        Label(candidate["name"].string ?? "", systemImage: "circle")
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(minHeight: 44)
                    }
                    .buttonStyle(.borderless)
                }
            }
        }
    }

    private func select(_ item: J?) {
        guard item == nil || options.contains(where: { $0 == item }) else {
            editing.cancelPhoto()
            changedOptions = true
            return
        }
        editing.select(item)
        changedOptions = false
    }

    private func save() async throws {
        try await editing.save(in: store)
    }
}
