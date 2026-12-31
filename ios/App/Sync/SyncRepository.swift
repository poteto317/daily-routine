import FirebaseFirestore
import Foundation

@MainActor
protocol SyncGateway {
    func latest() async throws -> SyncRecord?
    func history() async throws -> SyncHistory
    func upload(_ request: SyncUpload, allowLarge: Bool,
                check: @escaping @Sendable () throws -> Void) async throws -> RemoteRevision
    func delete(_ entry: SyncEntry, confirmed: SyncHistory, check: @escaping @Sendable () throws -> Void) async throws
    func observe(_ receive: @escaping @MainActor (Bool) -> Void) throws -> () -> Void
}

@MainActor
final class SyncRepository: SyncGateway {
    private let cloud: CloudAccess
    private let user: DocumentReference

    init(cloud: CloudAccess) throws {
        self.cloud = cloud
        user = try cloud.document("users/" + SyncDocuments.documentID(cloud.uid))
    }

    func observe(_ receive: @escaping @MainActor (Bool) -> Void) throws -> () -> Void {
        try cloud.observe(user) { snapshot in
            guard let snapshot else { receive(false); return }
            guard !snapshot.metadata.isFromCache, !snapshot.metadata.hasPendingWrites else { return }
            receive(true)
        }
    }

    func latest() async throws -> SyncRecord? {
        try await transaction { documents, _ in (try documents.latest(), nil) }
    }

    func history() async throws -> SyncHistory {
        try await transaction(withHistory: true) { documents, ids in (try documents.history(ids: ids), nil) }
    }

    func upload(_ request: SyncUpload, allowLarge: Bool,
                check: @escaping @Sendable () throws -> Void) async throws -> RemoteRevision {
        try await transaction(withHistory: true, check: check) { documents, ids in
            let batch = try documents.upload(request, ids: ids, now: Int(Date().timeIntervalSince1970 * 1000),
                                             allowLarge: allowLarge)
            guard let revision = batch.latest else { throw SyncError.incomplete }
            return (revision, batch)
        }
    }

    func delete(_ entry: SyncEntry, confirmed: SyncHistory, check: @escaping @Sendable () throws -> Void) async throws {
        try await transaction(withHistory: true, check: check) { documents, ids in
            ((), try documents.delete(entry, confirmed: confirmed, ids: ids))
        }
    }

    /// 一覧取得を含めて 30 秒。SDK の取引は 1 回限り。履歴の ID 以外は全て取引内で読み直す。
    private func transaction<T>(withHistory: Bool = false, check: @escaping @Sendable () throws -> Void = {},
                                plan: @escaping (SyncDocuments, [String]) throws -> (T, SyncBatch?)) async throws -> T {
        do {
            return try await CloudRequest().run { [cloud, user] in
                try check()
                let ids = withHistory ? try await cloud.read(user.collection("syncSnapshots")).map(\.documentID) : []
                let gate = cloud.gate
                try check()
                return try await cloud.transaction { tx in
                    let context = SyncTransaction(user: user, transaction: tx, gate: gate)
                    let docs = try SyncDocuments(uid: user.documentID, read: context.read)
                    let (result, batch) = try plan(docs, ids)
                    try check()
                    if let batch { try context.apply(batch) }
                    try check()
                    return result
                }
            }
        } catch let error as NSError where error.domain == FirestoreErrorDomain &&
            error.code == FirestoreErrorCode.Code.aborted.rawValue {
            throw SyncError.changed
        }
    }
}

/// SDK の取引ブロック内にだけ存在する。同じ文書の二度目以降の参照は同じ読み取り結果を使う。
private final class SyncTransaction {
    private let user: DocumentReference
    private let transaction: Transaction
    private let gate: SessionGate
    private var cache = [String: J?]()

    init(user: DocumentReference, transaction: Transaction, gate: SessionGate) {
        self.user = user
        self.transaction = transaction
        self.gate = gate
    }

    func read(_ path: String) throws -> J? {
        try gate.check()
        if let value = cache[path] { return value }
        let snapshot = try transaction.getDocument(user.firestore.document(path))
        guard !snapshot.metadata.isFromCache, !snapshot.metadata.hasPendingWrites else { throw CloudError.unconfirmed }
        guard snapshot.exists else { cache[path] = .some(nil); return nil }
        guard var fields = snapshot.data() else { throw SyncError.incomplete }
        fields.removeValue(forKey: "updatedAt")
        for key in ["lastModified", "uploadedAt"] {
            if let time = fields[key] as? Timestamp {
                fields[key] = time.seconds * 1_000 + Int64(time.nanoseconds) / 1_000_000
            }
        }
        let value = try CloudValue.json(fields)
        cache[path] = value
        return value
    }

    func apply(_ batch: SyncBatch) throws {
        for (path, change) in batch.changes {
            try gate.check()
            let ref = user.firestore.document(path)
            switch change {
            case .delete:
                transaction.deleteDocument(ref)
            case .promotion(let metadata):
                // 親の未対応属性、本文、元の更新時刻をそのまま保持する。
                transaction.updateData(["iosPromotion": try CloudValue.fields(metadata)], forDocument: ref)
            case .set(let data):
                var fields = try CloudValue.fields(data)
                if path == user.path || ref.parent.collectionID == "syncSnapshots" {
                    fields["updatedAt"] = FieldValue.serverTimestamp()
                }
                transaction.setData(fields, forDocument: ref)
            }
        }
    }
}
