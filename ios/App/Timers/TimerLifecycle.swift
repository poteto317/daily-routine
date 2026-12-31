import AudioToolbox
import SwiftUI

/// AppShell の、画面切替で破棄されない位置から呼ぶ。
extension View {
    func timerLifecycle() -> some View {
        modifier(TimerLifecycle())
    }
}

private struct TimerLifecycle: ViewModifier {
    @Environment(DailyStore.self) private var store
    @Environment(\.scenePhase) private var scene
    @State private var issue: String?
    @State private var attempt = 0

    private struct Observation: Equatable {
        let session: UUID
        let active: Bool
        let timer: J?
        let attempt: Int
    }

    func body(content: Content) -> some View {
        let observation = Observation(session: store.sessionID, active: store.isCurrent && scene == .active,
                                      timer: store.local.fields[Pomodoro.key], attempt: attempt)
        content
            .onReceive(NotificationCenter.default.publisher(for: UIApplication.significantTimeChangeNotification)) { _ in
                attempt += 1
            }
            .task(id: observation) {
                issue = nil
                guard observation.active, observation.timer != nil else { return }
                do {
                    try await TimerCoordinator.monitor(store) {
                        if scene == .active { TimerChime.play() }
                    }
                    if store.isCurrent { store.refreshClock() }
                } catch is CancellationError {
                    // 休止・区間の変更・ログアウト時に監視を終了する。
                } catch {
                    guard !Task.isCancelled, store.isCurrent, store.sessionID == observation.session else { return }
                    issue = error.localizedDescription
                }
            }
            .alert("ポモドーロを確定できませんでした", isPresented: .init(
                get: { issue != nil }, set: { if !$0 { issue = nil } }
            )) {
                Button("再試行") { attempt += 1 }
                Button("閉じる", role: .cancel) {}
            } message: {
                Text((issue ?? "") + "\n端末のタイマーは保持しています。")
            }
    }
}

@MainActor
enum TimerChime {
    static func play() {
        guard AppLaunch.current != .testHost, UIApplication.shared.applicationState == .active else { return }
        // システムの短い効果音。消音・音量設定を上書きしない。
        AudioServicesPlaySystemSoundWithCompletion(1057, nil)
    }
}
