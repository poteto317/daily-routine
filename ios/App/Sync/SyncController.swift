import FirebaseFirestore
import Foundation
import Observation

enum SyncMode { case smart, upload, download }

struct SyncPrompt: Identifiable {
    enum Action: Equatable {
        case upload, download, choose, large(Int)
        case restore(SyncEntry), delete(SyncEntry, SyncHistory)
    }

    let id = UUID()
    let action: Action
    let generation: Int
    let remote: RemoteRevision?
    var window: UUID? = nil
}

/// ログインごとに 1 個。履歴画面を閉じても同期とリモート変更通知を共有する。
@MainActor @Observable
final class SyncController {
    private let store: DailyStore
    private var gateway: (any SyncGateway)?
    private(set) var busy = false
    private(set) var checked = false
    private(set) var remote: RemoteRevision?
    private(set) var history: SyncHistory?
    private(set) var pending: SyncPrompt?
    private(set) var issue: String?
    private(set) var message: String?
    private(set) var watchIssue: String?

    @ObservationIgnored private var stopObserving: (() -> Void)?
    @ObservationIgnored private var lifetime = UUID()
    @ObservationIgnored private var activeOperation: UUID?
    @ObservationIgnored private var observation = 0
    @ObservationIgnored private var awaitingInitial = true
    @ObservationIgnored private var refreshQueued = false
    @ObservationIgnored private var listQueued = false

    @ObservationIgnored private var windows = Set<UUID>()
    @ObservationIgnored private var initial: Task<Void, Never>?

    var enabled: Bool {
        #if DEBUG && targetEnvironment(simulator) && !LOCAL_ONLY
        if gateway is SimulatedSyncGateway, UITestScenarios.recovery { return store.isCurrent }
        #endif
        return store.canUseCloud
    }

    var hasRemoteChanges: Bool {
        guard checked else { return false }
        return remote?.lastModified != store.sync.remoteTime || remote?.deviceID != store.sync.remoteDevice
            || remote?.contentTag != store.sync.remoteTag
    }

    init(store: DailyStore, gateway: (any SyncGateway)? = nil) {
        self.store = store
        self.gateway = gateway
    }

    deinit { stopObserving?() }

    func attach(_ window: UUID, session: SessionController) async {
        guard enabled, !Task.isCancelled else { return }
        windows.insert(window)
        // 開いた画面の寿命と切り離し、別画面からも初回読み込みの完了を待つ。
        if initial == nil {
            initial = Task { [weak self, weak session] in
                guard let self, let session, !Task.isCancelled else { return }
                await self.start(session: session)
            }
        }
        await initial?.value
    }

    func detach(_ window: UUID) {
        windows.remove(window)
        if pending?.window == window { cancel() }
    }

    private func present(_ prompt: SyncPrompt) {
        if let window = prompt.window, !windows.contains(window) { return }
        pending = prompt
    }

    func start(session: SessionController? = nil) async {
        guard enabled else { return }
        do {
            if gateway == nil, let session { gateway = try SyncRepository(cloud: session.requireCloud(for: store)) }
            guard let gateway else { throw CloudError.unavailable }
            if stopObserving == nil {
                let token = lifetime
                stopObserving = try gateway.observe { [weak self] valid in
                    guard let self, enabled, token == lifetime else { return }
                    observation += 1
                    if valid {
                        watchIssue = nil
                        refreshQueued = true
                        scheduleNext()
                    } else {
                        checked = false
                        watchIssue = "クラウドの変更通知が停止しました。再接続してください。"
                        stopObserving?()
                        stopObserving = nil
                    }
                }
            }
            await refresh()
        } catch { issue = Self.explain(error) }
    }

    func stop() {
        lifetime = UUID()
        initial?.cancel()
        initial = nil
        windows.removeAll()
        stopObserving?()
        stopObserving = nil
        refreshQueued = false
        listQueued = false
        pending = nil
    }

    func refresh() async {
        guard !busy, pending == nil else { refreshQueued = true; return }
        refreshQueued = false
        await run { gateway in
            let before = store.revision
            let value = try await readLatest(gateway)
            guard awaitingInitial else { return }
            awaitingInitial = false
            guard let value, store.sync.syncedAt == 0, !store.hasLocalChanges else { return }
            try await receive(value, expected: before)
            message = "クラウドから記録を取得しました。"
        }
    }

    func request(_ mode: SyncMode, window: UUID? = nil) async {
        await run { gateway in
            awaitingInitial = false
            let generation = store.revision
            let value = try await readLatest(gateway)
            try requireCurrent(generation)
            let action: SyncPrompt.Action
            if value == nil && mode == .download {
                message = "クラウドに記録がありません。"
                return
            } else if value != nil && store.sync.syncedAt == 0 && !store.hasLocalChanges {
                // まだ何も受信していない端末の表示用初期値で、クラウドを置き換えない。
                action = .download
            } else if value != nil && hasRemoteChanges && store.hasLocalChanges {
                action = .choose
            } else if mode == .upload || mode == .download {
                action = mode == .upload ? .upload : .download
            } else if hasRemoteChanges && value != nil {
                action = .download
            } else if store.hasLocalChanges || (hasRemoteChanges && value == nil) {
                action = .upload
            } else {
                message = value == nil ? "同期する記録がありません。" : "同期済みです。"
                return
            }
            present(SyncPrompt(action: action, generation: generation, remote: value?.revision, window: window))
        }
    }

    func list() async {
        guard !busy, pending == nil else { listQueued = true; return }
        listQueued = false
        await run { gateway in try await loadHistory(gateway) }
    }

    func ask(_ entry: SyncEntry, deleting: Bool, window: UUID? = nil) {
        guard enabled, !busy, pending == nil, let history, history.entries.contains(entry) else { return }
        awaitingInitial = false
        let action: SyncPrompt.Action = deleting ? .delete(entry, history) : .restore(entry)
        present(SyncPrompt(action: action, generation: store.revision, remote: history.latest, window: window))
    }

    func cancel(id: UUID? = nil) {
        guard id == nil || pending?.id == id else { return }
        pending = nil
        scheduleNext()
    }

    func confirm(_ choice: SyncMode? = nil, id: UUID? = nil) async {
        guard let prompt = pending, id == nil || id == prompt.id, !busy else { return }
        pending = nil
        await run { gateway in
            try requireCurrent(prompt.generation)
            let action: SyncPrompt.Action
            if prompt.action == .choose {
                guard choice == .upload || choice == .download else { throw SyncError.changed }
                action = choice == .upload ? .upload : .download
            } else { action = prompt.action }
            switch action {
            case .upload, .large:
                try await push(gateway, prompt: prompt)
            case .download:
                guard let record = try await readLatest(gateway), record.revision == prompt.remote else {
                    throw SyncError.changed
                }
                try await receive(record, expected: prompt.generation)
                message = "端末にダウンロードしました。"
            case .restore(let entry):
                let fresh = try await gateway.history()
                try requireCurrent(prompt.generation)
                guard fresh.entries.contains(entry) else { throw SyncError.changed }
                try await store.restore(entry, expected: prompt.generation) { self.isActive }
                try requireCurrent()
                history = fresh
                setRemote(fresh.latest)
                message = "この端末に履歴を復元しました。"
            case .delete(let entry, let confirmed):
                history = nil
                try await gateway.delete(entry, confirmed: confirmed, check: store.revisionCheck(prompt.generation))
                try requireCurrent()
                message = "同期履歴を削除しました。端末の記録はそのままです。"
                try await loadHistory(gateway)
            case .choose: throw SyncError.changed
            }
        }
    }

    private func loadHistory(_ gateway: any SyncGateway) async throws {
        let before = observation
        let fresh = try await gateway.history()
        try requireCurrent()
        guard before == observation else { listQueued = true; return }
        history = fresh
        setRemote(fresh.latest)
    }

    private func readLatest(_ gateway: any SyncGateway) async throws -> SyncRecord? {
        // 初回購読で同じ版の通知が届く場合がある。古い読み取り結果は捨て、
        // 処理中のまま再取得する。通信が安定しないときは古い内容を適用しない。
        for _ in 0..<3 {
            let before = observation
            let value = try await gateway.latest()
            try requireCurrent()
            if before == observation {
                setRemote(value?.revision)
                return value
            }
            guard watchIssue == nil else { throw CloudError.unconfirmed }
            refreshQueued = false
        }
        throw SyncError.changed
    }

    private func setRemote(_ value: RemoteRevision?) {
        remote = value
        checked = true
        if history?.latest != value { history = nil }
    }

    private func receive(_ value: SyncRecord, expected: Int) async throws {
        let readAt = observation
        try requireCurrent(expected)
        try await store.receive(value, expected: expected) {
            self.isActive && self.observation == readAt && self.checked && self.remote == value.revision
        }
        try requireCurrent()
    }

    private func push(_ gateway: any SyncGateway, prompt: SyncPrompt) async throws {
        let transfer = try SyncUpload(data: store.data, expected: prompt.remote, deviceID: store.sync.deviceID)
        let approved: Bool
        if case .large = prompt.action { approved = true } else { approved = false }
        if let size = transfer.warningBytes, !approved {
            present(SyncPrompt(action: .large(size), generation: prompt.generation,
                               remote: prompt.remote, window: prompt.window))
            return
        }
        let before = observation
        let receipt = try await store.beginUpload(transfer, expected: prompt.generation)
        try requireCurrent(prompt.generation)
        let version: RemoteRevision
        do {
            version = try await gateway.upload(transfer, allowLarge: approved, check: store.revisionCheck(prompt.generation))
        } catch SyncError.confirmationNeeded {
            try requireCurrent(prompt.generation)
            try await store.finishUpload(receipt, confirmed: nil)
            present(SyncPrompt(action: .large(786_432), generation: prompt.generation,
                               remote: prompt.remote, window: prompt.window))
            return
        }
        try requireCurrent()
        try await store.finishUpload(receipt, confirmed: version)
        try requireCurrent()
        history = nil
        if before == observation { setRemote(version) }
        message = store.hasLocalChanges ? "送信中に編集した分はまだ未送信です。" : "クラウドにアップロードしました。"
    }

    /// 成否不明の送信を再実行しない。同じ操作で作った履歴だけを送信済みと認める。
    private func reconcile(_ gateway: any SyncGateway) async throws {
        guard let receipt = store.sync.unconfirmed else { return }
        let fresh = try await gateway.history()
        try requireCurrent()
        let matching = fresh.entries.first { $0.id == receipt.id }?.source.revision
        try await store.finishUpload(receipt, confirmed: matching)
        try requireCurrent()
        history = fresh
        setRemote(fresh.latest)
        if matching != nil { message = "前回のアップロードが完了していたことを確認しました。" }
    }

    private var isActive: Bool { activeOperation == lifetime && enabled && !Task.isCancelled }

    private func requireCurrent(_ expected: Int? = nil) throws {
        guard isActive else { throw CloudError.inactive }
        if let expected, expected != store.revision { throw SyncError.changed }
    }

    private func run(_ operation: (any SyncGateway) async throws -> Void) async {
        guard enabled, let gateway, !busy, pending == nil else { return }
        activeOperation = lifetime
        busy = true
        issue = nil
        message = nil
        defer {
            busy = false
            activeOperation = nil
            scheduleNext()
        }
        do {
            try await reconcile(gateway)
            try requireCurrent()
            try await operation(gateway)
        } catch {
            guard isActive else { return }
            checked = false
            history = nil
            issue = Self.explain(error)
        }
    }

    private func scheduleNext() {
        guard enabled, !busy, pending == nil, refreshQueued || listQueued else { return }
        Task { [weak self] in
            guard let self, !busy, pending == nil else { return }
            if refreshQueued { await refresh() }
            else if listQueued { await list() }
        }
    }

    private static func explain(_ error: Error) -> String {
        if error is SyncError || error is CloudError || error is ProfileError || error is Payload.Invalid {
            return error.localizedDescription
        }
        switch (error as NSError).code {
        case FirestoreErrorCode.Code.permissionDenied.rawValue: return "同期の権限がありません。再度ログインしてください。"
        case FirestoreErrorCode.Code.resourceExhausted.rawValue: return "保存容量または利用上限を確認してください。"
        default: return "同期結果を確認できません。通信状態を確認し、再操作の前に最新の状態を取得してください。"
        }
    }
}
