import SwiftUI

struct DisplayClock: Equatable {
    private let minutes: Int

    init(settings: J) {
        let option = TimeSetting.refresh
        if let value = settings[option.id].int, option.range.contains(value) { minutes = value }
        else { minutes = 30 }
    }

    func next(after date: Date) -> Date {
        let midnight = JST.calendar.startOfDay(for: date).addingTimeInterval(86_400)
        return minutes == 0 ? midnight : min(midnight, date.addingTimeInterval(Double(minutes * 60)))
    }

    @MainActor
    func run(store: DailyStore, now: () -> Date = Date.init,
             wait: (TimeInterval) async throws -> Void = { try await Task.sleep(for: .seconds($0)) }) async {
        while store.isCurrent && !Task.isCancelled {
            let date = now()
            // 進捗の読み取りだけでは同期対象に変更を作らない。通知も store.today の変化を監視する。
            store.refreshClock(date)
            do { try await wait(next(after: date).timeIntervalSince(date)) }
            catch { return }
        }
    }
}

struct DisplayLifecycle: ViewModifier {
    @Environment(DailyStore.self) private var store
    @Environment(\.scenePhase) private var phase
    @State private var change = 0

    private struct Tick: Equatable {
        let clock: DisplayClock
        let active: Bool
        let change: Int
    }

    func body(content: Content) -> some View {
        let tick = Tick(clock: DisplayClock(settings: store.data["settings"]), active: phase == .active, change: change)
        content
            .onReceive(NotificationCenter.default.publisher(for: UIApplication.significantTimeChangeNotification)) { _ in
                change += 1
            }
            .task(id: tick) {
                guard tick.active else { return }
                #if DEBUG && targetEnvironment(simulator) && !LOCAL_ONLY
                if UITestScenarios.midnight {
                    let start = store.now
                    let reference = Date()
                    await tick.clock.run(store: store, now: { start.addingTimeInterval(Date().timeIntervalSince(reference)) })
                    return
                }
                #endif
                await tick.clock.run(store: store)
            }
    }
}
