import SwiftUI

struct MatrixDetailView: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let item: MatrixRow
    let query: String
    @State private var editing: Note?
    @State private var saving = false
    @State private var problem: String?

    private struct Note: Identifiable {
        let row: MatrixRow
        let original: String
        var id: String { row.key }
    }

    private var results: J { store.local["testMatrix"] }

    var body: some View {
        NavigationStack {
            if store.canUseMatrix {
                ScrollViewReader { reader in
                    List {
                        Section {
                            MatrixItemLabel(item: item, results: results)
                            if item.details.isEmpty { statusButtons(item) }
                            else {
                                MatrixSummary(items: item.details)
                                Text("PC と SP の判定は詳細の結果から自動で集計します。")
                                    .font(.footnote).foregroundStyle(.secondary)
                            }
                            editNote(item)
                        }
                        ForEach(item.details) { row in
                            Section {
                                Text(row.label).font(.headline)
                                if let expected = row.expected { Text("期待結果　\(expected)") }
                                statusButtons(row)
                                if !row.note(in: results).isEmpty { Text(row.note(in: results)).font(.callout) }
                                editNote(row)
                            } header: { Text(row.id) }
                            .id(row.key)
                        }
                    }
                    .onAppear {
                        guard !query.isEmpty, let match = item.details.first(where: {
                            $0.matches(query, filter: nil, results: results)
                        }) else { return }
                        reader.scrollTo(match.key, anchor: .top)
                    }
                    .disabled(saving)
                    .navigationTitle("テストの詳細")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) { Button("閉じる") { dismiss() }.disabled(saving) }
                        if saving { ToolbarItem(placement: .status) { ProgressView("保存中…") } }
                    }
                    .interactiveDismissDisabled(saving)
                    .sheet(item: $editing) { note in MatrixNoteEditor(row: note.row, original: note.original) }
                    .alert("判定を保存できませんでした",
                           isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
                        Button("閉じる") { problem = nil }
                    } message: { Text(problem ?? "") }
                }
            }
        }
    }

    private func editNote(_ row: MatrixRow) -> some View {
        Button("メモを編集", systemImage: "square.and.pencil") {
            editing = Note(row: row, original: row.note(in: results))
        }
        .frame(minHeight: 44).accessibilityIdentifier("matrix.note." + row.key)
    }

    private func statusButtons(_ row: MatrixRow) -> some View {
        RecordActions {
            ForEach(MatrixDevice.allCases, id: \.self) { device in
                let status = row.status(device, results: results)
                Button("\(device.rawValue.uppercased())　\(status.label)") {
                    guard !saving else { return }
                    saving = true
                    Task {
                        defer { saving = false }
                        do {
                            try await store.editMatrix { local in
                                guard row.status(device, results: local["testMatrix"]) == status else {
                                    throw JSONFileError.changed
                                }
                                try row.cycle(device, local: &local)
                            }
                        } catch { problem = error.localizedDescription }
                    }
                }
                .accessibilityIdentifier("matrix." + row.key + "." + device.rawValue)
                .accessibilityHint("次の判定は\(status.next.label)")
                .buttonStyle(.bordered).tint(status.tint)
            }
        }
    }
}

private struct MatrixNoteEditor: View {
    @Environment(DailyStore.self) private var store
    let row: MatrixRow
    let original: String
    @State private var draft: String

    init(row: MatrixRow, original: String) {
        self.row = row
        self.original = original
        _draft = State(initialValue: original)
    }

    var body: some View {
        RecordEditor("メモを編集", isDirty: draft != original, canSave: draft != original, save: {
            try await store.editMatrix { local in try row.note(draft, replacing: original, local: &local) }
        }) {
            Section {
                TextField("メモ", text: $draft, axis: .vertical).lineLimit(4...12)
            } header: { Text(row.label) }
        }
    }
}
