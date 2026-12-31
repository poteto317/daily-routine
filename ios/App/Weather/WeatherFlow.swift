import Foundation
import Observation

extension WeatherError {
    static func message(_ error: Error) -> String {
        if let weather = error as? WeatherError { return weather.localizedDescription }
        if let profile = error as? ProfileError { return profile.localizedDescription }
        if case CloudError.timeout = error { return Self.timeout.localizedDescription }
        if (error as? URLError)?.code == .timedOut { return Self.timeout.localizedDescription }
        return Self.failed.localizedDescription
    }
}

extension DailyStore {
    var weatherEnabled: Bool {
        guard isCurrent else { return false }
        return (data["settings"]["visibleFeatures"].fields["weather"] ?? true) == true
    }
}

@MainActor @Observable
final class WeatherFlow {
    enum Trigger { case automatic, manual, preload }

    private let store: DailyStore
    private let service: WeatherService
    @ObservationIgnored private var sharedPreload: Task<Void, Never>?
    private(set) var loading = false
    private(set) var problem: String?
    private(set) var nameProblem: String?

    /// 起動時の先読みと、複数画面から同時に更新した場合にも最新の要求だけを保存する。
    private static var latest: [UUID: UUID] = [:]

    init(store: DailyStore, service: WeatherService) {
        self.store = store
        self.service = service
    }

    var cached: WeatherCache? {
        guard store.weatherEnabled, let choice = try? WeatherSelection(store.local) else { return nil }
        return WeatherCache.read(store.local, for: choice, now: store.now)
    }

    var visibleForecast: Forecast? { cached?.forecast }

    var label: String {
        guard store.weatherEnabled, let place = try? WeatherSelection(store.local).place else { return "" }
        return place.name ?? WeatherCache.name(store.local, point: place.point, now: store.now) ?? place.point.label
    }

    /// 画面を離れた場合は、利用者が許可した起動時の先読みを継続する。
    func cancelSharedPreload() {
        sharedPreload?.cancel()
    }

    func refresh(_ trigger: Trigger) async {
        guard !loading, store.weatherEnabled, !Task.isCancelled,
              let choice = try? WeatherSelection(store.local), choice.accepted,
              trigger == .manual || !store.isLocalOnly else { return }
        if trigger == .preload && (!choice.preload || Self.latest[store.sessionID] != nil) { return }
        loading = true
        problem = nil
        nameProblem = nil
        defer { loading = false }
        if trigger == .automatic, let preload = WeatherPreload.job(store: store, choice: choice) {
            sharedPreload = preload
            await preload.value
            sharedPreload = nil
            guard !preload.isCancelled, !Task.isCancelled, store.weatherEnabled,
                  (try? WeatherSelection(store.local)) == choice else { return }
        }
        let saved = cached
        let needsForecast = trigger == .manual || saved?.age != .fresh || saved?.forecast.hours.isEmpty == true
        if trigger == .preload && !needsForecast { return }
        let needsName = choice.place.name == nil && WeatherCache.name(store.local, point: choice.place.point, now: store.now) == nil
        guard needsForecast || needsName else { return }

        let token = UUID()
        Self.latest[store.sessionID] = token
        defer {
            if Self.latest[store.sessionID] == token { Self.latest[store.sessionID] = nil }
        }
        async let name: Void = resolveName(choice, token: token, needed: needsName)
        if needsForecast { await fetch(choice, token: token) }
        await name
    }

    private func active(_ choice: WeatherSelection, token: UUID) -> Bool {
        !Task.isCancelled && store.weatherEnabled && Self.latest[store.sessionID] == token
            && (try? WeatherSelection(store.local)) == choice
    }

    private func fetch(_ choice: WeatherSelection, token: UUID) async {
        do {
            let result = try await CloudRequest(timeout: service.timeout).run { [self] in
                guard active(choice, token: token) else { throw CancellationError() }
                let url = try WeatherService.forecastURL(choice.place.point)
                let raw = try await service.request(url)
                try Task.checkCancellation()
                return try Forecast(raw: raw, placeID: choice.place.id)
            }
            guard active(choice, token: token) else { return }
            let now = store.now
            let today = JST.day(now)
            guard let current = result.from(today: today), current.days.first?.date == today else {
                throw WeatherError.invalid
            }
            try await store.editLocal { local in
                guard active(choice, token: token) else { throw CancellationError() }
                try WeatherCache.store(current, for: choice, at: now, in: &local)
            }
        } catch {
            if active(choice, token: token) { problem = WeatherError.message(error) }
        }
    }

    private func resolveName(_ choice: WeatherSelection, token: UUID, needed: Bool) async {
        guard needed else { return }
        do {
            let address = try await CloudRequest(timeout: service.nameTimeout).run { [self] in
                guard active(choice, token: token) else { throw CancellationError() }
                return try await service.reverse(choice.place.point)
            }
            guard active(choice, token: token), let name = WeatherPlace.clean(address) else { return }
            try await store.editLocal { local in
                guard active(choice, token: token) else { throw CancellationError() }
                try WeatherCache.storeName(name, for: choice, at: store.now, in: &local)
            }
        } catch {
            if active(choice, token: token) {
                nameProblem = error is ProfileError ? WeatherError.message(error) : "地名を取得できないため座標で表示しています。"
            }
        }
    }
}

/// 起動時は許可済みの地点だけを対象とし、測位しない。表示と重なった場合は同じ取得を待つ。
@MainActor
enum WeatherPreload {
    private static var pending: [UUID: (WeatherSelection, Task<Void, Never>)] = [:]

    static func run(store: DailyStore, service: WeatherService = .live) async {
        guard !Task.isCancelled, store.weatherEnabled, !store.isLocalOnly,
              let choice = try? WeatherSelection(store.local), choice.preload, pending[store.sessionID] == nil else { return }
        let job = Task { @MainActor in
            guard (try? WeatherSelection(store.local)) == choice else { return }
            await WeatherFlow(store: store, service: service).refresh(.preload)
        }
        pending[store.sessionID] = (choice, job)
        defer { pending[store.sessionID] = nil }
        await withTaskCancellationHandler { await job.value } onCancel: { job.cancel() }
    }

    /// 保存確定時に中止し、非表示からすぐ戻しても古い応答を採用しない。
    static func cancelIfUnavailable(in store: DailyStore) {
        guard let (choice, job) = pending[store.sessionID] else { return }
        if !store.weatherEnabled || (try? WeatherSelection(store.local)) != choice {
            job.cancel()
        }
    }

    fileprivate static func job(store: DailyStore, choice: WeatherSelection) -> Task<Void, Never>? {
        guard let (selected, job) = pending[store.sessionID], choice == selected else { return nil }
        return job
    }
}
