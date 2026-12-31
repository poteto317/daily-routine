import SwiftUI

extension DailyStore {
    var canUseMatrix: Bool { isAdmin && !isAnonymous && !isLocalOnly }

    func editMatrix(_ action: (inout J) throws -> Void) async throws {
        try await editLocal { local in
            guard canUseMatrix else { throw ProfileError.inactive }
            try action(&local)
        }
    }
}

struct MatrixView: View {
    @Environment(DailyStore.self) private var store
    @State private var matrix: TestMatrix?
    @State private var failed = false
    @State private var attempt = 0

    var body: some View {
        Group {
            if !store.canUseMatrix {
                ContentUnavailableView("管理者専用です", systemImage: "lock")
            } else if let matrix {
                MatrixList(matrix: matrix)
            } else if failed {
                ContentUnavailableView {
                    Label("項目を読み込めません", systemImage: "exclamationmark.triangle")
                } actions: {
                    Button("再読み込み") { attempt += 1 }
                }
            } else {
                ProgressView("テスト項目を確認中…")
            }
        }
        .task(id: attempt) {
            guard store.canUseMatrix else { return }
            failed = false
            do {
                let source = try await Task.detached(priority: .userInitiated) { try TestMatrix.load() }.value
                guard !Task.isCancelled, store.canUseMatrix else { return }
                matrix = source
            } catch { if !Task.isCancelled { failed = true } }
        }
    }
}

private struct MatrixList: View {
    @Environment(DailyStore.self) private var store
    let matrix: TestMatrix
    @State private var search = ""
    @State private var filter: MatrixStatus?
    @State private var expanded = Set<String>()
    @State private var selected: MatrixRow?
    @State private var resetTarget: J?
    @State private var resetting = false
    @State private var problem: String?

    private var results: J { store.local["testMatrix"] }
    private var query: String { search.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var visible: [TestMatrix.Category] {
        matrix.categories.compactMap { category in
            let text = category.title.localizedCaseInsensitiveContains(query) ? "" : query
            let rows = category.items.filter { $0.matches(text, filter: filter, results: results) }
            return rows.isEmpty ? nil : TestMatrix.Category(id: category.id, title: category.title,
                                                            badge: category.badge, items: rows)
        }
    }

    var body: some View {
        let categories = visible
        List {
            Section {
                DailyHeading(title: "テストマトリクス", systemImage: "checklist",
                             subtitle: "判定とメモはこの端末のアカウントに保存されます。")
                MatrixSummary(items: matrix.categories.flatMap(\.items))
                TextField("項目・手順・メモを検索", text: $search)
                    .textFieldStyle(.roundedBorder).submitLabel(.search)
                    .accessibilityIdentifier("matrix.search")
                Picker("判定で絞り込み", selection: $filter) {
                    Text("すべて").tag(MatrixStatus?.none)
                    ForEach(MatrixStatus.allCases, id: \.self) { value in
                        Text(value.label).tag(Optional(value))
                    }
                }
                RecordActions {
                    Button("全展開") { expand(categories) }
                    Button("全折りたたみ") { expanded.removeAll() }
                }
                .buttonStyle(.bordered)
            }
            if categories.isEmpty {
                ContentUnavailableView("該当するテストがありません", systemImage: "magnifyingglass")
            }
            ForEach(categories) { category in
                Section {
                    Button {
                        if !expanded.insert(category.id).inserted { expanded.remove(category.id) }
                    } label: {
                        VStack(alignment: .leading, spacing: 8) {
                            Label(category.title, systemImage: expanded.contains(category.id) ? "chevron.down" : "chevron.right")
                                .font(.headline)
                            if let badge = category.badge { Text(badge).font(.caption).foregroundStyle(DailyTheme.teal) }
                            MatrixSummary(items: category.items, compact: true)
                        }
                        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .accessibilityValue(expanded.contains(category.id) ? "展開中" : "折りたたみ中")
                    if expanded.contains(category.id) {
                        ForEach(category.items) { item in
                            Button { selected = item } label: {
                                MatrixItemLabel(item: item, results: results)
                            }
                            .accessibilityIdentifier("matrix." + item.id)
                        }
                    }
                }
            }
            Section {
                if resetting { ProgressView("リセット中…") }
                Button("判定とメモをリセット", role: .destructive) { resetTarget = results }
                    .frame(minHeight: 44).disabled(resetting || results == .null)
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .frame(maxWidth: 900)
        .onChange(of: search) { expand(visible) }
        .onChange(of: filter) { expand(visible) }
        .sheet(item: $selected) { item in MatrixDetailView(item: item, query: query) }
        .alert("すべての判定とメモを初期状態に戻しますか？",
               isPresented: Binding(get: { resetTarget != nil }, set: { if !$0 { resetTarget = nil } }),
               presenting: resetTarget) { expected in
            Button("リセット", role: .destructive) { reset(expected) }
            Button("キャンセル", role: .cancel) {}
        } message: { _ in Text("検索や絞り込みで表示されていない項目も対象です。取り消せません。") }
        .alert("リセットできませんでした",
               isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
            Button("閉じる") { problem = nil }
        } message: { Text(problem ?? "") }
    }

    private func expand(_ categories: [TestMatrix.Category]) { expanded = Set(categories.map(\.id)) }

    private func reset(_ expected: J) {
        guard !resetting else { return }
        resetting = true
        Task {
            defer { resetting = false }
            do {
                try await store.editMatrix { local in
                    guard local["testMatrix"] == expected else { throw JSONFileError.changed }
                    TestMatrix.reset(&local)
                }
            } catch { problem = error.localizedDescription }
        }
    }
}

struct MatrixSummary: View {
    @Environment(DailyStore.self) private var store
    let items: [MatrixRow]
    var compact = false

    var body: some View {
        let stats = MatrixStats(items, results: store.local["testMatrix"])
        VStack(alignment: .leading, spacing: 6) {
            if !compact {
                ProgressView(value: Double(stats.progress), total: 100) {
                    Text("進捗 \(stats.progress)%").font(.headline)
                }
                .tint(DailyTheme.teal)
            }
            Text("全 \(stats.total) 件　OK \(stats.ok)　NG \(stats.ng)　未確認 \(stats.unchecked)")
                .font(.subheadline).foregroundStyle(Color.secondary).monospacedDigit()
        }
    }
}

struct MatrixItemLabel: View {
    let item: MatrixRow
    let results: J

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("\(item.id)　\(item.label)").font(.headline).foregroundStyle(.primary)
            RecordActions {
                ForEach(MatrixDevice.allCases, id: \.self) { device in
                    let status = item.status(device, results: results)
                    Text("\(device.rawValue.uppercased())　\(status.label)")
                        .font(.subheadline.weight(.semibold)).foregroundStyle(status.tint)
                }
            }
            if !item.note(in: results).isEmpty {
                Text(item.note(in: results)).font(.callout).foregroundStyle(.secondary)
            }
            if !item.details.isEmpty { Text("詳細 \(item.details.count) 件").font(.caption) }
        }
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
    }
}

extension MatrixStatus {
    var tint: Color {
        switch self {
        case .ok: DailyTheme.teal
        case .ng: .red
        case .na: DailyTheme.warm
        case .unchecked: .secondary
        }
    }
}
