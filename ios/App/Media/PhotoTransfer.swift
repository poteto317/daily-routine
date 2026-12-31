import Foundation

/// 認証済みのセッションから判定のたびに取得する。保存・ログ出力しない。
struct PhotoCredentials {
    let idToken: String
    let appCheck: String
    let expires: Date

    func validate() throws {
        guard expires > Date(), [idToken, appCheck].allSatisfy({
            !$0.isEmpty && $0.utf8.allSatisfy { (33...126).contains($0) }
        }) else { throw CloudError.unconfirmed }
    }
}

enum PhotoServiceError: LocalizedError, Equatable {
    case limit, permission, unavailable, failed

    var errorDescription: String? {
        switch self {
        case .limit: "本日の判定回数の上限（20回）に達しました。手入力で記録できます。"
        case .permission: "ログイン状態またはアプリを確認できません。手入力で記録できます。"
        case .unavailable: "現在、写真の判定は利用できません。手入力で記録できます。"
        case .failed: "写真を判定できませんでした。手入力で記録できます。"
        }
    }
}

/// Firebase の callable 形式で、このプロジェクトの写真判定 2 関数だけに送信する。
/// https://firebase.google.com/docs/functions/callable-reference
@MainActor
final class PhotoTransfer {
    static let project = "daily-routine-app-8a832"
    private let timeout: TimeInterval
    private var session: URLSession?

    init(configuration: URLSessionConfiguration = .ephemeral, timeout: TimeInterval = 70) {
        self.timeout = timeout
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = configuration.protocolClasses
        config.timeoutIntervalForResource = timeout
        config.timeoutIntervalForRequest = timeout
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.urlCredentialStorage = nil
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        session = URLSession(configuration: config, delegate: PhotoSessionPolicy(), delegateQueue: nil)
    }

    deinit { session?.invalidateAndCancel() }

    func invalidate() {
        session?.invalidateAndCancel()
        session = nil
    }

    func call(_ operation: PhotoOperation, payload: J, credentials: PhotoCredentials,
              current: @MainActor () throws -> Void) async throws -> J {
        try Task.checkCancellation()
        try current()
        try credentials.validate()
        let body = try await Self.encode(payload)
        guard let session, let url = URL(string: "https://asia-northeast1-\(Self.project).cloudfunctions.net/\(operation.rawValue)")
        else { throw CloudError.inactive }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        request.httpMethod = "POST"
        request.httpShouldHandleCookies = false
        request.httpBody = body
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer " + credentials.idToken, forHTTPHeaderField: "Authorization")
        request.setValue(credentials.appCheck, forHTTPHeaderField: "X-Firebase-AppCheck")

        // エンコード中に中止・ログアウト・期限切れになった場合、通信を開始しない。
        try current()
        try credentials.validate()
        try Task.checkCancellation()
        do {
            // data(for:) のキャンセルは進行中の URLSessionDataTask にも伝わる。
            let (data, response) = try await session.data(for: request)
            try Task.checkCancellation()
            try current()
            guard self.session === session else { throw CloudError.inactive }
            guard let http = response as? HTTPURLResponse, http.url == url,
                  http.mimeType?.lowercased() == "application/json" else { throw PhotoServiceError.failed }
            return try Self.result(data, status: http.statusCode)
        } catch let error as URLError {
            if self.session == nil || Task.isCancelled { throw CancellationError() }
            if error.code == .timedOut { throw CloudError.timeout }
            throw PhotoServiceError.failed
        }
    }

    private nonisolated static func encode(_ payload: J) async throws -> Data {
        try Task.checkCancellation()
        return try JSONEncoder().encode(J.object(["data": payload]))
    }

    /// エラーは HTTP 200 の応答にも含まれ得る。サーバーの生の文言は利用者に表示しない。
    private static func result(_ data: Data, status: Int) throws -> J {
        guard let response = try? JSONDocument.decode(data, limit: 256 * 1024) else { throw PhotoServiceError.failed }
        if let error = response.fields["error"] {
            switch error["status"].string {
            case "RESOURCE_EXHAUSTED": throw PhotoServiceError.limit
            case "UNAUTHENTICATED", "PERMISSION_DENIED": throw PhotoServiceError.permission
            case "FAILED_PRECONDITION", "UNAVAILABLE": throw PhotoServiceError.unavailable
            case "DEADLINE_EXCEEDED": throw CloudError.timeout
            default: throw PhotoServiceError.failed
            }
        }
        guard status == 200, let value = response.fields["data"] ?? response.fields["result"]
        else { throw PhotoServiceError.failed }
        return value
    }
}

private final class PhotoSessionPolicy: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        // 応答本文が続いても待たず、元の POST と認証情報の転送をいずれも止める。
        task.cancel()
        completionHandler(nil)
    }
}
