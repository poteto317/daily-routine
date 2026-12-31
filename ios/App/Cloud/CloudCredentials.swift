import Foundation

enum CloudProject {
    static let id = "daily-routine-app-8a832"
}

/// 通信ごとに認証済みのセッションから取得する。保存・ログ出力しない。
struct CloudCredentials {
    let idToken: String
    let appCheck: String
    let expires: Date

    func validate() throws {
        guard expires > Date(), [idToken, appCheck].allSatisfy({
            !$0.isEmpty && $0.utf8.allSatisfy { (33...126).contains($0) }
        }) else { throw CloudError.unconfirmed }
    }
}
