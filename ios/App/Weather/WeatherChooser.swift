import Foundation
import Observation

/// 入力中に検索しない。再入力・離脱・利用者交代の後には候補や許可結果を持ち越さない。
@MainActor @Observable
final class WeatherChooser {
    private let store: DailyStore
    private let service: WeatherService
    private var generation = UUID()
    private(set) var results: [WeatherPlace] = []
    private(set) var current: WeatherPlace?
    private(set) var loading = false
    private(set) var problem: String?

    init(store: DailyStore, service: WeatherService) {
        self.store = store
        self.service = service
    }

    func cancel() {
        generation = UUID()
        results = []
        current = nil
        problem = nil
        loading = false
    }

    func search(_ query: String) async {
        await perform(timeout: service.timeout) { [service] in
            let url = try WeatherService.searchURL(query)
            return try WeatherPlace.candidates(await service.request(url))
        }
    }

    func locate() async {
        await perform(timeout: .seconds(60)) { [service] in
            [WeatherPlace(point: try await service.locate())]
        }
    }

    private func perform(timeout: Duration, operation: @escaping @MainActor () async throws -> [WeatherPlace]) async {
        guard !loading, store.weatherEnabled, !Task.isCancelled, let choice = try? WeatherSelection(store.local) else { return }
        cancel()
        loading = true
        let operationID = generation
        func active() -> Bool {
            !Task.isCancelled && store.weatherEnabled && generation == operationID && (try? WeatherSelection(store.local)) == choice
        }
        defer { if generation == operationID { loading = false } }
        do {
            let places = try await CloudRequest(timeout: timeout).run {
                guard active() else { throw CancellationError() }
                return try await operation()
            }
            guard active() else { return }
            if let first = places.first, first.name == nil { current = first }
            else if places.isEmpty { problem = "候補が見つかりません。市区町村名などで検索してください。" }
            else { results = places }
        } catch {
            if active() { problem = WeatherError.message(error) }
        }
    }
}
