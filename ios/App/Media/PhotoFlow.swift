import AVFoundation
import Foundation
import Observation

@MainActor
enum CameraPermission {
    static func require(available: Bool, status: () -> AVAuthorizationStatus, request: () async -> Bool) async throws {
        try Task.checkCancellation()
        guard available else { throw PhotoError.noCamera }
        switch status() {
        case .authorized: return
        case .notDetermined:
            let granted = await request()
            try Task.checkCancellation()
            guard granted, status() == .authorized else { throw PhotoError.permission }
        default: throw PhotoError.permission
        }
    }

    static func ask() async throws {
        try await require(available: AVCaptureDevice.default(for: .video) != nil, status: {
            AVCaptureDevice.authorizationStatus(for: .video)
        }, request: {
            await AVCaptureDevice.requestAccess(for: .video)
        })
    }
}

/// 端末の許可、写真読み込み、確認、判定をひとつの選択に紐付ける。遅れて終わった操作は破棄する。
@MainActor @Observable
final class PhotoFlow {
    enum Stage { case idle, requesting, camera, loading, preview, sending }

    private(set) var stage = Stage.idle
    private(set) var jpeg: Data?
    private(set) var issue: String?
    private let onSelectionStart: @MainActor () -> Void
    private var owner: UUID?
    private var generation = UUID()
    @ObservationIgnored private var task: Task<Void, Never>?
    var busy: Bool { stage == .loading || stage == .requesting || stage == .sending }

    static let interruption = "すでに送信された写真の判定や利用回数の消費は、取り消せない場合があります。"

    init(onSelectionStart: @escaping @MainActor () -> Void = {}) {
        self.onSelectionStart = onSelectionStart
    }

    /// 写真を選ぶ操作の開始と実データの受け取りの両方で旧結果を無効にする。
    /// 選択画面での中止や、読み込みに失敗した場合も、前の写真の判定を使わせない。
    func beginSelection() {
        cancel()
        onSelectionStart()
    }

    func cancel() {
        generation = UUID()
        task?.cancel()
        task = nil
        owner = nil
        jpeg = nil
        issue = stage == .sending ? "写真の送信と結果の待機を中止しました。\n" + Self.interruption : nil
        stage = .idle
    }

    @discardableResult
    func openCamera(store: DailyStore,
                    request: @escaping @MainActor () async throws -> Void = { try await CameraPermission.ask() }) -> Task<Void, Never>? {
        guard !busy, PhotoRequest.denial(for: store) == nil else { return nil }
        beginSelection()
        owner = store.sessionID
        stage = .requesting
        let opening = Task { [generation] in
            do {
                guard current(generation, store) else { return }
                try await request()
                guard current(generation, store) else { return }
                stage = .camera
                task = nil
            } catch { fail(error, generation, store) }
        }
        task = opening
        return opening
    }

    @discardableResult
    func select(store: DailyStore, read: @escaping @MainActor () async throws -> Data) -> Task<Void, Never> {
        beginSelection()
        owner = store.sessionID
        stage = .loading
        let loading = Task { [generation] in
            do {
                if let reason = PhotoRequest.denial(for: store) { throw reason }
                let image = try await CloudRequest().run {
                    let bytes = try await read()
                    try Task.checkCancellation()
                    return try await PhotoProcessor.prepare(bytes)
                }
                guard current(generation, store) else { return }
                jpeg = image
                stage = .preview
                task = nil
            } catch { fail(error, generation, store) }
        }
        task = loading
        return loading
    }

    @discardableResult
    func confirm(_ purpose: PhotoPurpose, request: PhotoRequest, store: DailyStore,
                 receive: @escaping @MainActor (J, [J], Data?) throws -> Void) -> Task<Void, Never>? {
        guard stage == .preview, let jpeg, current(generation, store) else { return nil }
        stage = .sending
        let sending = Task { [generation] in
            do {
                let response = try await request.call(purpose.operation.rawValue, jpeg: jpeg,
                                                      fields: purpose.fields, store: store)
                guard current(generation, store) else { return }
                let review = purpose.operation == .receipt && response != .null ? jpeg : nil
                try receive(response, purpose.options, review)
                self.jpeg = nil
                stage = .idle
                task = nil
            } catch { fail(error, generation, store) }
        }
        task = sending
        return sending
    }

    private func current(_ id: UUID, _ store: DailyStore) -> Bool {
        guard id == generation else { return false }
        guard owner == store.sessionID, store.isCurrent, !Task.isCancelled else {
            cancel()
            return false
        }
        return true
    }

    private func fail(_ error: Error, _ id: UUID, _ store: DailyStore) {
        guard id == generation else { return }
        let sending = stage == .sending
        cancel()
        guard store.isCurrent else { return }
        if let error = error as? PhotoError {
            issue = error.localizedDescription
        } else if let error = error as? CloudError, error == .timeout {
            issue = sending ? "判定の待ち時間を超えました。\n" + Self.interruption : "写真の読み込みが時間切れになりました。もう一度選んでください。"
        } else if let error = error as? PhotoServiceError {
            issue = error.localizedDescription + (error == .failed ? "\n" + Self.interruption : "")
        } else if sending {
            issue = "写真を判定できませんでした。手入力でも記録できます。\n" + Self.interruption
        } else {
            issue = PhotoError.unreadable.localizedDescription
        }
    }
}
