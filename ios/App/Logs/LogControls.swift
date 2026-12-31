import SwiftUI

/// シートは開いた時点の値を編集し、途中で同期された一覧から対象を引き直さない。
struct LogEditorItem<Draft>: Identifiable {
    let id = UUID()
    let draft: Draft

    init(_ draft: Draft) { self.draft = draft }
}

struct LogColumns<Left: View, Right: View>: View {
    @Environment(\.horizontalSizeClass) private var width
    @Environment(\.dynamicTypeSize) private var size
    @ViewBuilder let left: () -> Left
    @ViewBuilder let right: () -> Right

    var body: some View {
        let layout = width == .regular && !size.isAccessibilitySize
            ? AnyLayout(HStackLayout(alignment: .top, spacing: 16))
            : AnyLayout(VStackLayout(alignment: .leading, spacing: 16))
        layout {
            left().frame(maxWidth: .infinity, alignment: .leading)
            right().frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

struct LogActions: View {
    @Environment(DailyStore.self) private var store
    let entry: LogEntry
    let target: String
    let edit: () -> Void

    var body: some View {
        RecordActions {
            Button("編集", systemImage: "pencil", action: edit)
                .buttonStyle(.bordered)
                .accessibilityLabel("\(target)を編集")
            DeleteRecordButton(target) {
                try await store.edit { try DailyRecords.delete(entry, in: &$0) }
            }
        }
        .id(entry.rowKey)
    }
}

struct LogTimestamps: View {
    let entry: LogEntry

    var body: some View {
        let stored = LogText.timestamp(entry.text("createdAt"))
        let updated = LogText.timestamp(entry.text("updatedAt"))
        VStack(alignment: .leading, spacing: 4) {
            if let stored { Text("記録　\(stored)") }
            if let updated, stored != updated || entry.text("createdAt") != entry.text("updatedAt") {
                Text("更新　\(updated)")
            }
        }
        .font(.footnote)
        .foregroundStyle(DailyTheme.caption)
    }
}

struct LogNumberField: View {
    @FocusState private var focused: Bool
    let title: String
    @Binding var value: String
    let example: String
    let identifier: String

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.subheadline).foregroundStyle(DailyTheme.caption)
            TextField("例　\(example)", text: $value)
                .font(.title3.weight(.semibold).monospacedDigit())
                .keyboardType(.decimalPad)
                .focused($focused)
                .frame(minHeight: 44)
                .accessibilityLabel(title)
                .accessibilityIdentifier(identifier)
                .toolbar {
                    ToolbarItemGroup(placement: .keyboard) {
                        if focused {
                            Spacer()
                            Button("完了") { focused = false }
                        }
                    }
                }
        }
    }
}

struct LogAddButton: View {
    let title: String
    let identifier: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Label(title, systemImage: "plus")
                .font(.headline)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, minHeight: 28)
        }
        .buttonStyle(.borderedProminent)
        .controlSize(.large)
        .tint(DailyTheme.blue)
        .foregroundStyle(DailyTheme.surface)
        .accessibilityIdentifier(identifier)
    }
}

struct LogChoice: View {
    @Environment(\.dynamicTypeSize) private var size
    let title: String
    let options: [String]
    let names: [String: String]
    @Binding var value: String

    var body: some View {
        if size.isAccessibilitySize {
            picker.pickerStyle(.menu).frame(minHeight: 44)
        } else {
            picker.pickerStyle(.segmented).frame(minHeight: 44)
        }
    }

    private var picker: some View {
        Picker(title, selection: $value) {
            ForEach(options, id: \.self) { id in
                Text(names[id] ?? id).tag(id)
            }
        }
    }
}

struct LogFormatNotice: View {
    let days: Set<String>

    var body: some View {
        if !days.isEmpty {
            let dates = days.sorted(by: >).prefix(3).map { key in
                key.isEmpty ? "日付なし" : LogText.day(String(key.prefix(24)))
            }.joined(separator: "、")
            let suffix = days.count > 3 ? "ほか\(days.count - 3)日" : ""
            Label {
                VStack(alignment: .leading, spacing: 5) {
                    Text("\(dates)\(suffix)").font(.subheadline.bold())
                    Text("日付または記録の形式が正しくないため表示できません。元のデータは残っています。")
                        .font(.subheadline)
                }
            } icon: {
                Image(systemName: "exclamationmark.triangle.fill")
            }
            .fixedSize(horizontal: false, vertical: true)
            .foregroundStyle(DailyTheme.warm)
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("logs.invalid")
        }
    }
}
