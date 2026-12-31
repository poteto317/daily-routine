import Foundation

enum AccountError: LocalizedError {
    case denied, conflict, ownAccount, pendingProfile, authUnknown, keyUnknown, reportDenied, reportUnknown
    case invalid(String)

    var errorDescription: String? {
        switch self {
        case .denied: "管理者権限を確認できません。"
        case .conflict: "確認した内容が変更されています。状態を更新して確認してください。"
        case .ownAccount: "自分の削除や管理者権限の変更はできません。"
        case .pendingProfile:
            "ログイン情報を登録しました。プロフィールと権限の保存を確認できません。ログアウトする前に管理画面から再保存してください。"
        case .authUnknown:
            "登録結果を確認できません。再操作の前に Firebase Authentication で登録状況を確認してください。"
        case .keyUnknown:
            "完了を確認できません。状態を更新してください。新しいキーを控えていない場合は再発行または失効してください。"
        case .reportDenied: "報告が許可されませんでした。ログインと端末の認証を確認してください。"
        case .reportUnknown:
            "送信結果を確認できません。通信状態を確認し、内容を変えずにもう一度送信してください。"
        case .invalid(let reason): reason
        }
    }

    static func message(_ error: Error) -> String {
        if let known = error as? AccountError { return known.localizedDescription }
        if let cloud = error as? CloudError { return cloud.localizedDescription }
        return "処理を確認できません。通信状態と権限を確認して、一覧を更新してください。"
    }
}
