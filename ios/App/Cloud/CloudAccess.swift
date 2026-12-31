import FirebaseAppCheck
import FirebaseAuth
import FirebaseCore
import FirebaseFirestore
import FirebaseFunctions
import Foundation
import os

/// 初期化済みの依存だけを受け取る。既定の FirebaseApp を暗黙に作ったり参照したりしない。
@MainActor
final class CloudAccess {
    let gate: SessionGate
    let keyChanges = APIKeyChange()
    let uid: String
    private weak var store: DailyStore?
    private let auth: Auth
    private var photoTransfer: PhotoTransfer?
    private let database: Firestore
    private let functions: Functions?
    private let request: CloudRequest

    init(store: DailyStore, auth: Auth, database: Firestore, functions: Functions? = nil,
         request: CloudRequest = CloudRequest()) throws {
        guard store.canUseCloud else { throw CloudError.unavailable }
        guard let user = auth.currentUser, user.uid == store.uid else { throw CloudError.inactive }
        self.store = store
        self.uid = store.uid
        self.auth = auth
        self.database = database
        self.functions = functions
        self.request = request
        self.gate = SessionGate(uid: store.uid, sessionID: store.sessionID) { [weak user] in
            guard let user, auth.currentUser === user else { return nil }
            return user.uid
        }
    }

    func invalidate() {
        gate.invalidate()
        photoTransfer?.invalidate()
        photoTransfer = nil
    }

    func check() throws {
        guard let store, store.canUseCloud,
              SessionGate.permits(previous: gate.identity,
                                  current: .init(uid: store.uid, sessionID: store.sessionID))
        else { throw CloudError.inactive }
        try gate.check()
    }

    func document(_ path: String) throws -> DocumentReference {
        try check()
        try Self.validatePath(path, document: true)
        return database.document(path)
    }

    func collection(_ path: String) throws -> CollectionReference {
        try check()
        try Self.validatePath(path, document: false)
        return database.collection(path)
    }

    static func validatePath(_ path: String, document: Bool) throws {
        let keys = path.components(separatedBy: "/")
        guard keys.count.isMultiple(of: 2) == document,
              keys.allSatisfy({ !$0.isEmpty && $0 != "." && $0 != ".." && $0.utf8.count <= 1_500 })
        else { throw CloudError.invalidPath }
    }

    func read(_ reference: DocumentReference) async throws -> DocumentSnapshot {
        guard reference.firestore === database else { throw CloudError.invalidPath }
        return try await perform {
            let snapshot = try await reference.getDocument(source: .server)
            try Self.requireServer(snapshot.metadata)
            return snapshot
        }
    }

    func read(_ query: Query) async throws -> [QueryDocumentSnapshot] {
        guard query.firestore === database else { throw CloudError.invalidPath }
        return try await perform {
            let result = try await query.getDocuments(source: .server)
            try Self.requireServer(result.metadata)
            for document in result.documents { try Self.requireServer(document.metadata) }
            return result.documents
        }
    }

    private static func requireServer(_ metadata: SnapshotMetadata) throws {
        guard !metadata.isFromCache, !metadata.hasPendingWrites else { throw CloudError.unconfirmed }
    }

    /// キャッシュ移行・未確定書き込みも通知し、権限の購読元で即座に表示を止める。
    func observe(_ reference: DocumentReference,
                 receive: @escaping @MainActor (DocumentSnapshot?) -> Void) throws -> () -> Void {
        try check()
        guard reference.firestore === database else { throw CloudError.invalidPath }
        let active = OSAllocatedUnfairLock(initialState: true)
        let listener = reference.addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
            Task { @MainActor in
                guard let self, active.withLock({ $0 }), (try? self.check()) != nil else { return }
                receive(error == nil ? snapshot : nil)
            }
        }
        return {
            active.withLock { $0 = false }
            listener.remove()
        }
    }

    /// 取引の更新ブロックは SDK のワーカーで実行される。確定に渡す直前にも世代・期限を確認する。
    func transaction<T>(_ update: @escaping (Transaction) throws -> T) async throws -> T {
        let options = TransactionOptions()
        options.maxAttempts = 1
        let deadline = ContinuousClock.now.advanced(by: request.timeout)
        let active = OSAllocatedUnfairLock(initialState: true)
        defer { active.withLock { $0 = false } }
        return try await perform { [database, gate] in
            try await withCheckedThrowingContinuation { continuation in
                database.runTransaction(with: options, block: { transaction, errorPointer in
                    do {
                        try gate.check()
                        guard active.withLock({ $0 }), ContinuousClock.now < deadline else { throw CloudError.timeout }
                        let value = try update(transaction)
                        try gate.check()
                        guard active.withLock({ $0 }), ContinuousClock.now < deadline else { throw CloudError.timeout }
                        return TransactionValue(value)
                    } catch {
                        errorPointer?.pointee = error as NSError
                        return nil
                    }
                }, completion: { result, error in
                    if let error { continuation.resume(throwing: error) }
                    else if let box = result as? TransactionValue<T> { continuation.resume(returning: box.value) }
                    else { continuation.resume(throwing: CloudError.unconfirmed) }
                })
            }
        }
    }

    /// 既存アプリのトークンだけを取得し、URLSession 側では再取得しない。
    func photoCredentials() async throws -> PhotoCredentials {
        try await verifiedCredentials()
    }

    /// syncRoutines は認証と App Check を写真判定と同じ条件で検証する。
    /// Messaging が扱う既定アプリと認証中のアプリが異なる場合はトークンを取得しない。
    func notificationCredentials() async throws -> PhotoCredentials {
        guard NotificationConfiguration.enabled else { throw CloudError.unavailable }
        try check()
        guard let app = auth.app, app.name == "__FIRAPP_DEFAULT",
              FirebaseApp.allApps?[app.name] === app,
              app.options.bundleID == Bundle.main.bundleIdentifier else { throw CloudError.unavailable }
        return try await verifiedCredentials()
    }

    private func verifiedCredentials() async throws -> PhotoCredentials {
        try check()
        guard let store, !store.isAnonymous, functions != nil,
              let user = auth.currentUser, !user.isAnonymous, let app = auth.app,
              app.options.projectID == PhotoTransfer.project,
              let appCheck = AppCheck.appCheck(app: app) else { throw CloudError.unavailable }
        return try await perform {
            let identity = try await user.getIDTokenResult()
            try Task.checkCancellation()
            try self.check()
            guard !identity.token.isEmpty, identity.expirationDate > Date(),
                  !identity.signInProvider.isEmpty, identity.signInProvider != "anonymous"
            else { throw CloudError.unconfirmed }
            let issued = try await appCheck.token(forcingRefresh: false)
            try Task.checkCancellation()
            try self.check()
            let tokens = PhotoCredentials(idToken: identity.token, appCheck: issued.token,
                                          expires: min(identity.expirationDate, issued.expirationDate))
            try tokens.validate()
            return tokens
        }
    }

    func callPhoto(_ operation: PhotoOperation, payload: J, credentials: PhotoCredentials) async throws -> J {
        try check()
        guard let store, !store.isAnonymous, auth.currentUser?.isAnonymous == false else { throw CloudError.inactive }
        let transfer = photoTransfer ?? PhotoTransfer()
        photoTransfer = transfer
        return try await transfer.call(operation, payload: payload, credentials: credentials, current: check)
    }

    func call(_ name: String, payload: J) async throws -> J {
        try check()
        guard let functions, PhotoOperation(rawValue: name) == nil else { throw CloudError.unavailable }
        let values = try CloudValue.fields(payload)
        return try await perform {
            let function = functions.httpsCallable(name)
            function.timeoutInterval = 30
            let response = try await function.call(values)
            return try CloudValue.json(response.data)
        }
    }

    private func perform<T>(_ operation: @escaping @MainActor () async throws -> T) async throws -> T {
        try check()
        do {
            let result = try await gate.run(request: request, operation)
            try check()
            return result
        } catch {
            try check()
            throw error
        }
    }
}

/// SDK の Any? と Swift の Void、Optional の未設定を区別する。
private final class TransactionValue<T> {
    let value: T
    init(_ value: T) { self.value = value }
}
