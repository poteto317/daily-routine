import CryptoKit
import FirebaseFirestore
import UIKit

/// 同じセッションの未確定分だけを照合する。画面を開き直しても本文や認証情報は保持しない。
@MainActor
final class ReportReceipts {
    private static let sessions = NSMapTable<DailyStore, ReportReceipts>.weakToStrongObjects()
    private var pending: [SHA256.Digest: String] = [:]
    private var sending = false

    static func forStore(_ store: DailyStore) -> ReportReceipts {
        if let receipts = sessions.object(forKey: store) { return receipts }
        let receipts = ReportReceipts()
        sessions.setObject(receipts, forKey: store)
        return receipts
    }

    func submit(_ draft: ReportDraft, saved: (String) async throws -> Bool,
                write: (String) async throws -> Void) async throws -> String {
        guard !sending else { throw AccountError.reportUnknown }
        sending = true
        defer { sending = false }

        let bytes = try JSONSerialization.data(withJSONObject: draft.content, options: .sortedKeys)
        let digest = SHA256.hash(data: bytes)
        let previous = pending[digest]
        let id = previous ?? UUID().uuidString
        pending[digest] = id
        if previous != nil, try await saved(id) {
            pending[digest] = nil
            return id
        }
        try Task.checkCancellation()
        do {
            try await write(id)
        } catch {
            try Task.checkCancellation()
            guard try await saved(id) else { throw error }
        }
        try Task.checkCancellation()
        pending[digest] = nil
        return id
    }
}

@MainActor
struct ReportRepository {
    let session: SessionController
    let store: DailyStore

    func submit(_ draft: ReportDraft) async throws -> String {
        guard store.canReport, !session.isAnonymous else { throw AccountError.reportDenied }
        let cloud = try session.requireCloud(for: store)
        let uid = cloud.uid
        let fields = try draft.fields(uid: uid, meta: metadata(), serverTime: FieldValue.serverTimestamp())
        do {
            return try await cloud.gate.run {
                try await ReportReceipts.forStore(store).submit(draft) { id in
                    do {
                        let saved = try await cloud.read(cloud.document("bugReports/" + id))
                        return draft.matches(uid: uid, saved: saved.data() ?? [:])
                    } catch where permissionDenied(error) {
                        // 未作成の文書は所有者を確認できないため、読み取りが拒否される。
                        return false
                    }
                } write: { id in
                    let ref = try cloud.document("bugReports/" + id)
                    try await cloud.transaction { transaction -> Void in
                        transaction.setData(fields, forDocument: ref)
                    }
                }
            }
        } catch where permissionDenied(error) {
            throw AccountError.reportDenied
        } catch {
            throw AccountError.reportUnknown
        }
    }

    private func permissionDenied(_ error: Error) -> Bool {
        let failure = error as NSError
        return failure.domain == FirestoreErrorDomain && failure.code == FirestoreErrorCode.Code.permissionDenied.rawValue
    }

    private func metadata() -> [String: String] {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        return [
            "appVersion": String(version.prefix(50)), "url": "/bug-report",
            "userAgent": "iOS " + UIDevice.current.systemVersion,
            "locale": String(Locale.current.identifier.prefix(20)),
            "timezone": String(TimeZone.current.identifier.prefix(50)), "createdAtClient": JST.iso(Date())
        ]
    }
}
