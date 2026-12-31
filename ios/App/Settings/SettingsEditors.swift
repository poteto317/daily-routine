import SwiftUI

struct TimeSettingsEditor: View {
    @Environment(DailyStore.self) private var store
    let original: J
    @State private var draft: [TimeSetting: String] = [:]

    private func initial(_ option: TimeSetting) -> String {
        String(original[option.id].int ?? Payload.empty["settings"][option.id].int ?? 0)
    }

    var body: some View {
        let edits = draft.filter { initial($0.key) != $0.value }
        RecordEditor("時間の設定", isDirty: !edits.isEmpty,
                     canSave: !edits.isEmpty && edits.allSatisfy { $0.key.parse($0.value) != nil }, save: {
            try await store.edit { data in try TimeSetting.apply(edits, original: original, to: &data["settings"]) }
        }) {
            Section {
                ForEach(TimeSetting.allCases) { option in
                    let value = draft[option] ?? initial(option)
                    let title = "\(option.label)（\(option.range.lowerBound)〜\(option.range.upperBound) 分）"
                    VStack(alignment: .leading) {
                        Text(title).font(.subheadline)
                        TextField(title, text: Binding(get: { value }, set: { draft[option] = $0 }))
                            .textFieldStyle(.roundedBorder).keyboardType(.numberPad)
                            .accessibilityLabel(title).accessibilityIdentifier("settings." + option.id)
                        if option.parse(value) == nil {
                            Text("範囲内の整数を入力してください。").foregroundStyle(.red).font(.caption)
                        }
                    }
                }
            } header: {
                Text("新しい予定・タイマーと表示")
            } footer: {
                Text("開始後の通知と表示の自動更新は 0 分でオフになります。復帰時と日付が変わったときは常に更新します。")
            }
        }
    }
}

struct MenuOrderEditor: View {
    @Environment(DailyStore.self) private var store
    @State private var rows: [MenuEntry]
    private let original: [MenuEntry]
    private let admin: Bool

    init(entries: [MenuEntry], admin: Bool) {
        original = entries.filter { !$0.fixed }
        self.admin = admin
        _rows = State(initialValue: original)
    }

    var body: some View {
        RecordEditor("メニューの並び順", isDirty: rows != original, canSave: rows != original, save: {
            let next = rows.map(\.id)
            try await store.edit { data in
                guard store.isAdmin == admin else { throw JSONFileError.changed }
                try MenuEntry.reorder(&data, isAdmin: admin, expected: original.map(\.id), next: next)
            }
        }) {
            Section {
                ForEach(rows) { entry in
                    Label(entry.label, systemImage: entry.systemImage)
                        .frame(minHeight: 44)
                        .accessibilityIdentifier("order." + entry.id)
                        .accessibilityAction(named: "上へ移動") { move(entry, by: -1) }
                        .accessibilityAction(named: "下へ移動") { move(entry, by: 1) }
                }
                .onMove { indices, target in rows.move(fromOffsets: indices, toOffset: target) }
            } header: {
                MoveGuide()
            } footer: {
                Text("ルーティンは先頭、設定とアカウント管理は末尾に固定されます。非表示の項目の位置は変わりません。")
            }
        }
    }

    private func move(_ entry: MenuEntry, by offset: Int) {
        guard let index = rows.firstIndex(of: entry), rows.indices.contains(index + offset) else { return }
        rows.swapAt(index, index + offset)
    }

    /// RecordEditor 内の NavigationStack が提供する編集モードを使う。
    private struct MoveGuide: View {
        @Environment(\.editMode) private var editMode

        var body: some View {
            Text("長押ししてドラッグで移動")
                .onAppear { editMode?.wrappedValue = .active }
        }
    }
}

struct VisibilityEditor: View {
    @Environment(DailyStore.self) private var store
    let original: J
    let entries: [MenuEntry]
    let admin: Bool
    @State private var changes: [String: Bool] = [:]

    var body: some View {
        RecordEditor("機能の表示", isDirty: !changes.isEmpty, canSave: !changes.isEmpty, save: {
            try await store.edit { data in
                guard store.isAdmin == admin else { throw JSONFileError.changed }
                var current = data["settings"]["visibleFeatures"]
                for (key, enabled) in changes {
                    guard original[key] == current[key] else { throw JSONFileError.changed }
                    current[key] = .bool(enabled)
                }
                data["settings"]["visibleFeatures"] = current
            }
        }) {
            Section {
                ForEach(entries) { item in
                    if item.id == "todo-list-management" {
                        option("Todoリスト", key: "todoLists")
                    } else if let feature = item.feature, feature != "todoLists" {
                        option(item.label, key: feature)
                    }
                }
            } footer: {
                Text("非表示にしてもデータは残ります。個別のリストの表示は「Todoリスト管理」で変更できます。")
            }
        }
    }

    private func option(_ title: String, key: String) -> some View {
        let saved = original[key] != false
        return Toggle(title, isOn: Binding(get: { changes[key] ?? saved }, set: { enabled in
            changes[key] = saved == enabled ? nil : enabled
        }))
        .frame(minHeight: 44).accessibilityIdentifier("feature." + key)
    }
}
