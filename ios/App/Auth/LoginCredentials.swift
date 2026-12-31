import FirebaseAuth
import Foundation

/// パスワードは送信中のメモリにだけ置き、ログや利用者データへ含めない。
struct LoginCredentials: CustomStringConvertible, CustomDebugStringConvertible {
    let email: String
    let password: String
    let register: Bool
    var description: String { "LoginCredentials" }
    var debugDescription: String { description }

    init(email: String, password: String, register: Bool) throws {
        let address = email.trimmingCharacters(in: .whitespacesAndNewlines)
        let parts = address.components(separatedBy: "@")
        guard parts.count == 2, parts.allSatisfy({ !$0.isEmpty }),
              !address.contains(where: \.isWhitespace) else { throw LoginFailure.invalidEmail }
        guard password.utf16.count >= 6 else { throw LoginFailure.weakPassword }
        self.email = address
        self.password = password
        self.register = register
    }
}

enum LoginFailure: LocalizedError {
    case invalidEmail, weakPassword, invalidCredential, emailInUse, offline, limited, failed

    var errorDescription: String? {
        switch self {
        case .invalidEmail: "メールアドレスの形式を確認してください。"
        case .weakPassword: "パスワードは6文字以上で設定してください。"
        case .invalidCredential: "メールアドレスまたはパスワードが正しくありません。"
        case .emailInUse: "このメールアドレスは既に使用されています。"
        case .offline: "通信状態を確認して再度お試しください。"
        case .limited: "時間をおいてからもう一度お試しください。"
        case .failed: "認証できませんでした。入力内容と通信状態を確認してください。"
        }
    }

    static func message(_ error: Error) -> String {
        if let failure = error as? Self { return failure.localizedDescription }
        if error as? CloudError == .timeout {
            return "認証の結果を確認できません。新規登録の場合は、同じメールアドレスでログインをお試しください。"
        }
        let nsError = error as NSError
        guard nsError.domain == AuthErrors.domain else { return failed.localizedDescription }
        let failure: Self = switch AuthErrorCode(rawValue: nsError.code) {
        case .invalidEmail: .invalidEmail
        case .emailAlreadyInUse: .emailInUse
        case .weakPassword: .weakPassword
        case .wrongPassword, .invalidCredential, .userNotFound: .invalidCredential
        case .networkError: .offline
        case .tooManyRequests: .limited
        default: .failed
        }
        return failure.localizedDescription
    }
}

struct SessionUser: Equatable, Sendable {
    let uid: String
    let email: String?
    let isAnonymous: Bool

    func profile(at date: Date) -> J {
        let timestamp = J.string(JST.iso(date))
        let name = email?.components(separatedBy: "@").first ?? (isAnonymous ? "匿名ユーザー" : "")
        return [
            "email": .string(email ?? ""), "displayName": .string(name),
            "isAdmin": false, "isAnonymous": .bool(isAnonymous),
            "isTestUser": .bool(email == "test@example.com"),
            "createdAt": timestamp, "updatedAt": timestamp,
        ]
    }
}

enum GrantSnapshot: Equatable {
    case cached, pending, granted, absent, failed

    init(exists: Bool, cached: Bool, pending: Bool) {
        if cached { self = .cached }
        else if pending { self = .pending }
        else { self = exists ? .granted : .absent }
    }

    var allowsAdmin: Bool { self == .granted }
}
