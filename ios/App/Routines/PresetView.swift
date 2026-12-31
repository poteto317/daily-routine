import SwiftUI

struct PresetView: View {
    @Environment(DailyStore.self) private var store
    @Environment(AppNavigation.self) private var navigation
    @State private var action = RoutineAction()
    @State private var sheet: Sheet?

    private struct Sheet: Identifiable {
        let id = UUID()
        let preset: J?
        var applying = false
    }

    var body: some View {
        let rows = try? Schedule.rows(store.data, on: store.today)
        let presets = try? Presets.list(store.data)
        List {
            VStack(alignment: .leading, spacing: 12) {
                DailyHeading(title: "プリセット", systemImage: "square.stack.3d.up.fill",
                             subtitle: "曜日ごとの予定をまとめて保存し、別の曜日にも使えます。")
                if rows == nil || presets == nil {
                    Label("読み込めない記録があります。バックアップを確認してください。",
                          systemImage: "exclamationmark.triangle").foregroundStyle(DailyTheme.warm)
                    Button("設定を開く") { navigation.open("settings") }.buttonStyle(.bordered)
                } else if rows?.isEmpty == true {
                    Button("ルーティンを登録する", systemImage: "plus") { navigation.open("home") }
                        .buttonStyle(.borderedProminent).controlSize(.large)
                } else {
                    Button("プリセットを作成", systemImage: "plus") { sheet = Sheet(preset: nil) }
                        .buttonStyle(.borderedProminent).controlSize(.large)
                        .keyboardShortcut("n", modifiers: .command)
                        .accessibilityIdentifier("preset.add")
                }
            }
            .routineListRow()
            if let presets {
                if presets.isEmpty {
                    ContentUnavailableView("保存済みのプリセットはありません", systemImage: "tray")
                        .routineListRow()
                } else {
                    Text("保存済み  \(presets.count)件")
                        .font(.headline).accessibilityAddTraits(.isHeader).routineListRow()
                }
                ForEach(presets, id: \.presetID) { preset in
                    PresetCard(preset: preset, canApply: rows != nil, edit: { sheet = Sheet(preset: preset) },
                               apply: { sheet = Sheet(preset: preset, applying: true) },
                               copy: { action.run { try await store.edit { try Presets.duplicate(&$0, preset: preset) } } },
                               move: { delta in
                        if let index = presets.firstIndex(of: preset) {
                            move(presets, from: index, to: index + delta)
                        }
                    }, canMoveUp: preset != presets.first, canMoveDown: preset != presets.last)
                    .routineListRow()
                }
                .onMove { offsets, destination in
                    guard offsets.count == 1, let from = offsets.first else { return }
                    move(presets, from: from, to: destination > from ? destination - 1 : destination)
                }
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .frame(maxWidth: 880)
        .frame(maxWidth: .infinity)
        .background(DailyTheme.background)
        .navigationTitle("プリセット管理")
        .navigationBarTitleDisplayMode(.inline)
        .routineFeedback(action)
        .sheet(item: $sheet) { item in
            if item.applying, let preset = item.preset {
                PresetApplyView(preset: preset)
            } else {
                PresetEditor(rows: rows ?? [], preset: item.preset)
            }
        }
    }

    private func move(_ presets: [J], from: Int, to: Int) {
        guard from != to else { return }
        action.run {
            try await store.edit { try Presets.move(&$0, expected: presets, from: from, to: to) }
        }
    }
}

private extension J {
    var presetID: String { self["id"].string ?? "" }
}

private struct PresetCard: View {
    @Environment(DailyStore.self) private var store
    let preset: J
    let canApply: Bool
    let edit: () -> Void
    let apply: () -> Void
    let copy: () -> Void
    let move: (Int) -> Void
    let canMoveUp: Bool
    let canMoveDown: Bool

    var body: some View {
        let rows = Presets.templates(preset)
        let valid = !rows.isEmpty && preset["routineTemplates"].items.allSatisfy(Presets.valid)
        let name = preset["name"].string ?? ""
        let duration = rows.reduce(0) { $0 + ($1["duration"].int ?? 0) }
        DailySection(name, systemImage: "square.stack.3d.up") {
            if let detail = preset["description"].string, !detail.isEmpty {
                Text(detail).font(.subheadline).foregroundStyle(RoutinePalette.muted)
            }
            if !valid {
                Text("使えない予定があります。編集で元の曜日を選んでください。")
                    .font(.subheadline).foregroundStyle(DailyTheme.warm)
            }
            if !rows.isEmpty {
                DisclosureGroup("\(rows.count)件・合計\(duration)分") {
                    PresetPreview(values: rows)
                }
                .frame(minHeight: 44)
            }
            RecordActions {
                Button("曜日に適用", action: apply)
                    .buttonStyle(.borderedProminent)
                    .disabled(!canApply || !valid)
                    .accessibilityIdentifier("preset.apply.\(preset.presetID)")
                Button("編集", action: edit)
                    .buttonStyle(.bordered)
                    .accessibilityIdentifier("preset.edit.\(preset.presetID)")
                Menu {
                    Button("複製", systemImage: "doc.on.doc", action: copy)
                    Button("上へ移動", systemImage: "arrow.up") { move(-1) }.disabled(!canMoveUp)
                    Button("下へ移動", systemImage: "arrow.down") { move(1) }.disabled(!canMoveDown)
                } label: {
                    Label("その他", systemImage: "ellipsis.circle")
                }
                .accessibilityIdentifier("preset.actions.\(preset.presetID)")
                DeleteRecordButton(name, message: "すでに適用したルーティンは残ります。") {
                    try await store.edit { try Presets.delete(&$0, preset: preset) }
                }
            }
        }
        .buttonStyle(.borderless)
    }
}

struct PresetPreview: View {
    let values: [J]

    var body: some View {
        ForEach(values.indices, id: \.self) { index in
            let row = RoutineRow(json: values[index])
            VStack(alignment: .leading, spacing: 5) {
                Text("\(row.start)　\(row.title)").font(.headline).monospacedDigit()
                let delay = row.notification ?? 0
                Label("\(row.category.label)・\(row.duration)分" + (delay > 0 ? "・\(delay)分後に通知" : ""),
                      systemImage: row.category.symbol)
                    .font(.subheadline).foregroundStyle(row.category.tint)
                if !row.detail.isEmpty { Text(row.detail).font(.subheadline).foregroundStyle(RoutinePalette.muted) }
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 4)
            .accessibilityElement(children: .combine)
        }
    }
}
