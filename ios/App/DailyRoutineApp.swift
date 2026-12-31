import SwiftUI

@main
struct DailyRoutineApp: App {
    var body: some Scene {
        WindowGroup {
            if ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil {
                // 単体テストのホストでは認証・通知・利用者ファイルに触れない。
                Color.clear
            } else {
                ApplicationRoot()
                    .environment(\.locale, Locale(identifier: "ja_JP"))
                    .environment(\.calendar, JST.calendar)
                    .environment(\.timeZone, JST.calendar.timeZone)
            }
        }
    }
}

struct ApplicationRoot: View {
    var body: some View {
        NavigationStack {
            ContentUnavailableView("ログインできません", systemImage: "calendar.badge.exclamationmark",
                                   description: Text("アプリの認証設定を確認してください。"))
                .navigationTitle("デイリールーティン")
        }
    }
}
