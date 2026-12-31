import CryptoKit
import FirebaseFirestore
import Foundation
import Security

struct APIKeyInfo: Hashable {
    let hash: String
    let createdAt: Date?
    let expiresAt: Date?
    let readOnly: Bool

    init(uid: String, hash: String, fields: [String: Any]) throws {
        guard !uid.isEmpty, fields["uid"] as? String == uid, !hash.isEmpty, !hash.contains("/") else {
            throw CloudError.invalidData
        }
        self.hash = hash
        createdAt = (fields["createdAt"] as? Timestamp)?.dateValue()
        expiresAt = (fields["expiresAt"] as? Timestamp)?.dateValue()
        // agentApi は未知の値でも scope があれば読み取り専用として扱う。
        readOnly = fields.keys.contains("scope")
    }

    fileprivate init(hash: String, readOnly: Bool, now: Date) {
        self.hash = hash
        self.createdAt = now
        self.readOnly = readOnly
        // 端末のタイムゾーン・夏時間に依存しない固定の90日。サーバーの保存精度に合わせる。
        let expiryMS = Int64(now.timeIntervalSince1970 * 1000) + 90 * 86_400_000
        self.expiresAt = Date(timeIntervalSince1970: Double(expiryMS) / 1000)
    }

    private var validHash: Bool {
        hash.utf8.count == 64 && hash.utf8.allSatisfy { (48...57).contains($0) || (97...102).contains($0) }
    }

    func active(at date: Date) -> Bool {
        validHash && expiresAt.map { date < $0 } == true
    }

    func fields(uid: String, serverTime: Any) throws -> [String: Any] {
        guard validHash, !uid.isEmpty, let expiresAt else { throw CloudError.invalidData }
        let ms = Int64((expiresAt.timeIntervalSince1970 * 1000).rounded())
        let timestamp = Timestamp(seconds: ms / 1000, nanoseconds: Int32(ms % 1000) * 1_000_000)
        var values: [String: Any] = ["uid": uid, "createdAt": serverTime, "expiresAt": timestamp]
        if readOnly { values["scope"] = "read" }
        return values
    }
}

/// 平文を保存・同期しない。発行画面を閉じたら手元の乱数も破棄する。
final class IssuedAPIKey: Identifiable {
    private var bytes: Data
    private(set) var info: APIKeyInfo
    var secret: String? { bytes.isEmpty ? nil : Self.encode(bytes) }

    init(readOnly: Bool, now: Date = Date()) throws {
        var random = Data(count: 32)
        let status = random.withUnsafeMutableBytes { buffer -> OSStatus in
            guard let base = buffer.baseAddress else { return errSecParam }
            return SecRandomCopyBytes(kSecRandomDefault, buffer.count, base)
        }
        guard status == errSecSuccess else { throw CloudError.unavailable }
        bytes = random
        let hash = SHA256.hash(data: Data(Self.encode(random).utf8)).map { String(format: "%02x", $0) }.joined()
        info = APIKeyInfo(hash: hash, readOnly: readOnly, now: now)
    }

    private static func encode(_ bytes: Data) -> String {
        "drk_" + bytes.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    func confirm(_ saved: APIKeyInfo?) throws {
        guard let saved, saved.hash == info.hash, saved.readOnly == info.readOnly,
              saved.expiresAt == info.expiresAt, saved.createdAt != nil, saved.active(at: Date())
        else { throw AccountError.keyUnknown }
        info = saved
    }

    func erase() {
        bytes.resetBytes(in: bytes.indices)
        bytes.removeAll()
    }

    deinit { erase() }
}
