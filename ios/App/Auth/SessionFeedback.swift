import SwiftUI

struct LocalStorageNotice: View {
    var body: some View {
        Section {
            Label("端末専用版", systemImage: "internaldrive")
                .foregroundStyle(Color.accentColor)
                .font(.headline)
            Text("記録はこの端末だけに保存され、他の端末とは同期されません。")
            Text("アプリを削除すると記録も消えます。機種変更や削除の前に、設定から記録を書き出してアプリの外に保存してください。")
                .foregroundStyle(.secondary)
        }
    }
}

struct SessionFeedback: View {
    @Environment(SessionController.self) private var session

    var body: some View {
        if let message = session.profileProblem {
            Label(message, systemImage: "icloud.slash")
            Button("プロフィールを再確認") { session.retryProfile() }
        } else if session.savingProfile {
            ProgressView("プロフィールを確認中…")
        }
        if session.grant == .failed {
            Label("管理権限を確認できませんでした。", systemImage: "person.badge.shield.checkmark")
            Button("権限を再確認") { session.refreshGrant() }
        }
        if let problem = session.problem {
            Text(problem).foregroundStyle(.red)
        }
    }
}

struct LogoutButton: View {
    @Environment(SessionController.self) private var session
    @State private var confirming = false

    var body: some View {
        Button("ログアウト", role: .destructive) { confirming = true }
            .frame(minHeight: 44)
            .confirmationDialog("ログアウトしますか？", isPresented: $confirming, titleVisibility: .visible) {
                Button("ログアウト", role: .destructive) { session.logout() }
                Button("キャンセル", role: .cancel) {}
            } message: {
                if session.isAnonymous {
                    Text("匿名アカウントには戻れなくなり、記録も開けなくなります。")
                } else {
                    Text("端末の記録は残ります。再び同じアカウントでログインすると開けます。")
                }
            }
    }
}
