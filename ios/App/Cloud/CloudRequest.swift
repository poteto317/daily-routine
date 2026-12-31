import Foundation
import os

enum CloudError: LocalizedError {
    case unavailable, inactive, timeout, unconfirmed, invalidData, invalidPath

    var errorDescription: String? {
        switch self {
        case .unavailable: "この環境ではクラウドを利用できません。"
        case .inactive: "ログイン状態が変わったため、操作を中止しました。"
        case .timeout: "通信が時間切れになりました。反映済みの場合があるため、再操作の前にサーバーの状態を確認してください。"
        case .unconfirmed: "サーバーで確定したデータを取得できませんでした。"
        case .invalidData: "クラウドのデータ形式が正しくありません。"
        case .invalidPath: "クラウドの保存先を確認できません。"
        }
    }
}

/// SDK の完了を待ち続ける子タスクがあっても、期限・中止で呼び出し元を解放する。
struct CloudRequest: Sendable {
    let timeout: Duration
    init(timeout: Duration = .seconds(30)) { self.timeout = timeout }

    @MainActor
    func run<T>(_ operation: @escaping @MainActor () async throws -> T) async throws -> T {
        try Task.checkCancellation()
        let race = RequestRace<T>()
        let deadline = ContinuousClock.now.advanced(by: timeout)
        let result = try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                race.begin(until: deadline, continuation: continuation, operation: operation)
            }
        } onCancel: {
            Task { @MainActor in race.finish(.failure(CancellationError())) }
        }
        try Task.checkCancellation()
        return result
    }
}

@MainActor
private final class RequestRace<T> {
    private var result: CheckedContinuation<T, Error>?
    private var timer: Task<Void, Never>?
    private var operation: Task<Void, Never>?

    func begin(until deadline: ContinuousClock.Instant, continuation: CheckedContinuation<T, Error>,
               operation: @escaping @MainActor () async throws -> T) {
        result = continuation
        timer = Task {
            do { try await Task.sleep(until: deadline, clock: .continuous) }
            catch { return }
            finish(.failure(CloudError.timeout))
        }
        self.operation = Task {
            do {
                try Task.checkCancellation()
                guard ContinuousClock.now < deadline else { throw CloudError.timeout }
                let value = try await operation()
                guard ContinuousClock.now < deadline else { throw CloudError.timeout }
                finish(.success(value))
            } catch {
                finish(.failure(error))
            }
        }
    }

    func finish(_ outcome: Result<T, Error>) {
        guard let result else { return }
        self.result = nil
        timer?.cancel()
        operation?.cancel()
        timer = nil
        operation = nil
        result.resume(with: outcome)
    }
}

/// 認証状態と、同一 UID へ戻った場合も再利用しないセッションの両方を照合する。
final class SessionGate: Sendable {
    struct Identity: Equatable, Sendable {
        let uid: String
        let sessionID: UUID
    }

    let identity: Identity
    private let currentUID: @Sendable () -> String?
    private let active = OSAllocatedUnfairLock(initialState: true)

    init(uid: String, sessionID: UUID, currentUID: @escaping @Sendable () -> String?) {
        identity = Identity(uid: uid, sessionID: sessionID)
        self.currentUID = currentUID
    }

    static func permits(previous: Identity, current: Identity?) -> Bool { previous == current }

    func check() throws {
        guard currentUID() == identity.uid, active.withLock({ $0 }) else { throw CloudError.inactive }
    }

    func invalidate() { active.withLock { $0 = false } }

    @MainActor
    func run<T>(request: CloudRequest = CloudRequest(),
                _ operation: @escaping @MainActor () async throws -> T) async throws -> T {
        try check()
        do {
            let result = try await request.run {
                try self.check()
                return try await operation()
            }
            try check()
            return result
        } catch {
            try check()
            throw error
        }
    }
}
