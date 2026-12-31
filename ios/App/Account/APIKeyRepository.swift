import FirebaseFirestore
import Foundation

@MainActor
final class APIKeyChange {
    private var changing = false

    /// 応答だけ失われた場合も再発行せず、発行直後の全件をサーバーで確認する。
    @discardableResult
    func apply(confirmed: [APIKeyInfo], next: APIKeyInfo?, read: () async throws -> [APIKeyInfo],
               write: ([APIKeyInfo], APIKeyInfo?) async throws -> Void) async throws -> APIKeyInfo? {
        // 同じセッションの別ウィンドウからの発行・失効は、再照合が終わるまで受け付けない。
        guard !changing else { throw AccountError.conflict }
        changing = true
        defer { changing = false }
        let before = try await read()
        guard Set(confirmed) == Set(before), before.count == confirmed.count,
              !before.contains(where: { $0.hash == next?.hash }) else { throw AccountError.conflict }
        try Task.checkCancellation()
        do {
            try await write(before, next)
        } catch {
            try Task.checkCancellation()
        }
        try Task.checkCancellation()
        guard let after = try? await read() else { throw AccountError.keyUnknown }
        try Task.checkCancellation()
        if let next {
            guard let saved = after.first(where: { $0.hash == next.hash }),
                  saved.readOnly == next.readOnly, saved.expiresAt == next.expiresAt else {
                throw AccountError.keyUnknown
            }
            guard after.count == 1, saved.active(at: Date()) else {
                // 別の端末も空の一覧を見て発行した場合、表示できない自分の新規分だけを失効させる。
                // 失効時はサーバーの作成日時・権限・有効期限と所有者を取引内で再確認する。
                try? await write([saved], nil)
                throw AccountError.keyUnknown
            }
            return saved
        } else if !after.isEmpty {
            throw AccountError.keyUnknown
        }
        return nil
    }
}

@MainActor
struct APIKeyRepository {
    let session: SessionController
    let store: DailyStore

    func list() async throws -> [APIKeyInfo] {
        let cloud = try session.requireCloud(for: store)
        let query = try cloud.collection("apiKeys").whereField("uid", isEqualTo: cloud.uid)
        return try await cloud.read(query).map {
            try APIKeyInfo(uid: cloud.uid, hash: $0.documentID, fields: $0.data())
        }.sorted { ($0.createdAt ?? .distantPast) > ($1.createdAt ?? .distantPast) }
    }

    func issue(confirmed: [APIKeyInfo], readOnly: Bool) async throws -> IssuedAPIKey {
        let cloud = try session.requireCloud(for: store)
        let key = try IssuedAPIKey(readOnly: readOnly)
        do {
            let saved = try await change(cloud, confirmed: confirmed, next: key.info)
            try key.confirm(saved)
            return key
        } catch {
            key.erase()
            throw error
        }
    }

    func revoke(confirmed: [APIKeyInfo]) async throws {
        let cloud = try session.requireCloud(for: store)
        _ = try await change(cloud, confirmed: confirmed, next: nil)
    }

    private func change(_ cloud: CloudAccess, confirmed: [APIKeyInfo], next: APIKeyInfo?) async throws -> APIKeyInfo? {
        do {
            return try await cloud.gate.run {
                try await cloud.keyChanges.apply(confirmed: confirmed, next: next, read: list) { before, next in
                    let uid = cloud.uid
                    let previous = try before.map { try cloud.document("apiKeys/" + $0.hash) }
                    let newRef = try next.map { try cloud.document("apiKeys/" + $0.hash) }
                    try await cloud.transaction { transaction in
                        // 未作成の文書は読み取り不可。既存分だけを取引内で照合し、全件を原子的に差し替える。
                        for (expected, document) in zip(before, previous) {
                            let data = try transaction.getDocument(document).data() ?? [:]
                            guard try APIKeyInfo(uid: uid, hash: document.documentID, fields: data) == expected
                            else { throw AccountError.conflict }
                        }
                        if let next, let newRef {
                            let fields = try next.fields(uid: uid, serverTime: FieldValue.serverTimestamp())
                            transaction.setData(fields, forDocument: newRef)
                        }
                        for document in previous { transaction.deleteDocument(document) }
                    }
                }
            }
        } catch AccountError.conflict {
            throw AccountError.conflict
        } catch {
            throw AccountError.keyUnknown
        }
    }
}
