import SwiftUI

/// prepareImport で対象全体を検査し、確認文と反映用の変更を返す。ここではまだ記録を変更しない。
struct JSONFileControls: View {
    @Environment(DailyStore.self) private var store
    @State private var selection: JSONSelection?
    @State private var document: JSONDocument?
    @State private var pending: JSONRestore?
    @State private var importing = false
    @State private var exporting = false
    @State private var confirming = false
    @State private var progress: String?
    @State private var message: String?
    @State private var task: Task<Void, Never>?
    private let name: String
    private let context: String
    private let limit: Int
    private let export: (@MainActor () throws -> J)?
    private let prepareImport: (@MainActor (J) throws -> JSONRestore)?
    private var target: [String] { [name, context] }

    init(name: String, context: String = "", limit: Int = JSONDocument.defaultLimit,
         export: (@MainActor () throws -> J)? = nil,
         prepareImport: (@MainActor (J) throws -> JSONRestore)? = nil) {
        self.name = name
        self.context = context
        self.limit = limit
        self.export = export
        self.prepareImport = prepareImport
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            RecordActions {
                if let export {
                    Button("JSON を保存", systemImage: "square.and.arrow.up") {
                        begin { attempt in
                            progress = "書き出しを準備中…"
                            run(attempt) {
                                let value = try export()
                                let file = try await JSONDocument.export(value, store: store, limit: limit,
                                                                         selection: attempt)
                                try attempt.validate()
                                document = file
                                progress = nil
                                exporting = true
                            }
                        }
                    }
                }
                if prepareImport != nil {
                    Button("JSON を取り込む", systemImage: "square.and.arrow.down") {
                        begin { _ in importing = true }
                    }
                }
            }
            .buttonStyle(.bordered)
            .disabled(selection != nil || !store.isCurrent)
            if let progress { ProgressView(progress) }
            if let message { Text(message).font(.callout).foregroundStyle(DailyTheme.caption) }
        }
        .fileExporter(isPresented: $exporting, document: document, contentTypes: [.json],
                      defaultFilename: name, onCompletion: { result in
            guard selection != nil else { return }
            switch result {
            case .success: end("JSON を保存しました。")
            case .failure: end("JSON を保存できませんでした。対象と保存先を確認してください。")
            }
        }, onCancellation: { end() })
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json, .plainText],
                      allowsMultipleSelection: false, onCompletion: read, onCancellation: { end() })
        .alert("記録を置き換えますか？", isPresented: $confirming, presenting: pending) { restore in
            Button("取り込む", role: .destructive) {
                guard let attempt = selection else { return }
                progress = "取り込み中…"
                run(attempt) {
                    try await attempt.apply(restore, to: store, target: target)
                    end("JSON を取り込みました。")
                }
            }
            Button("キャンセル", role: .cancel) { end() }
        } message: { restore in
            Text(restore.summary + "\n必要な記録は先に書き出してください。")
        }
        .onChange(of: target) {
            end(selection == nil ? nil : JSONFileError.changed.localizedDescription)
        }
        .onChange(of: store.sessionID) { end() }
        .onDisappear { end() }
    }

    private func begin(_ action: (JSONSelection) -> Void) {
        guard selection == nil, store.isCurrent else { return }
        let attempt = JSONSelection(store: store, target: target)
        selection = attempt
        message = nil
        action(attempt)
    }

    private func read(_ result: Result<[URL], Error>) {
        guard let attempt = selection, let prepareImport else { return }
        progress = "内容を確認中…"
        run(attempt) {
            guard let url = try result.get().first else { throw JSONFileError.access }
            let value = try await JSONDocument.load(url, store: store, limit: limit)
            try attempt.validate()
            pending = try prepareImport(value)
            progress = nil
            confirming = true
        }
    }

    private func run(_ attempt: JSONSelection, action: @escaping @MainActor () async throws -> Void) {
        guard task == nil else { return }
        task = Task {
            defer { if selection === attempt { task = nil } }
            do {
                try attempt.validate()
                try await action()
            } catch {
                guard selection === attempt else { return }
                end((error as? LocalizedError)?.errorDescription ?? JSONFileError.access.localizedDescription)
            }
        }
    }

    private func end(_ result: String? = nil) {
        task?.cancel()
        selection?.cancel()
        selection = nil
        task = nil
        pending = nil
        document = nil
        progress = nil
        confirming = false
        importing = false
        exporting = false
        message = result
    }
}
