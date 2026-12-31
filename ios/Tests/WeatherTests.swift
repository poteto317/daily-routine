import CoreLocation
import SwiftUI
import XCTest
@testable import DailyRoutine

final class WeatherTests: XCTestCase {
    func testLocationRequiresOnlyForegroundPermission() throws {
        let explanation = try XCTUnwrap(Bundle.main.object(forInfoDictionaryKey: "NSLocationWhenInUseUsageDescription") as? String)
        XCTAssertFalse(explanation.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        XCTAssertNil(Bundle.main.object(forInfoDictionaryKey: "NSLocationAlwaysAndWhenInUseUsageDescription"))
        XCTAssertNil(Bundle.main.object(forInfoDictionaryKey: "NSLocationAlwaysUsageDescription"))
    }
}

private let winterDates = ["2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03",
                           "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"]

private func winterForecast() -> J {
    let times = winterDates.flatMap { date in (0..<24).map { J.string(date + String(format: "T%02d:00", $0)) } }
    func repeated(_ value: J) -> J { .array(Array(repeating: value, count: times.count)) }
    return [
        "latitude": 35.67435, "longitude": 139.65022,
        "timezone": "Asia/Tokyo", "utc_offset_seconds": 32400,
        "daily_units": ["temperature_2m_max": "°C", "temperature_2m_min": "°C", "precipitation_probability_max": "%"],
        "hourly_units": ["temperature_2m": "°C", "wind_speed_10m": "km/h", "relative_humidity_2m": "%",
                         "precipitation_probability": "%"],
        "daily": [
            "time": .array(winterDates.map(J.string)),
            "weather_code": [0, 1, 2, 3, 55, 86, 95, 1],
            "temperature_2m_max": [8.5, 11, -2.5, 14, 7, 6, 13, 9],
            "temperature_2m_min": [-2.5, -2.8, -3.7, 0, 1, 2, 3, 4],
            "precipitation_probability_max": [0, 15, 20, 30, 80, 90, 100, 10]
        ],
        "hourly": [
            "time": .array(times), "weather_code": repeated(77), "temperature_2m": repeated(-1.5),
            "precipitation_probability": repeated(35), "relative_humidity_2m": repeated(50.6),
            "wind_speed_10m": repeated(4.5)
        ]
    ]
}

extension WeatherTests {
    func testSevenDaysAndHoursUseJSTAndWebRounding() throws {
        let forecast = try Forecast(raw: winterForecast(), placeID: "35.68,139.65")
        XCTAssertEqual(forecast.days.count, 7)
        XCTAssertEqual(forecast.days.map(\.dayOfWeek), ["木", "金", "土", "日", "月", "火", "水"])
        XCTAssertEqual(forecast.days.map { $0.weather?.rawValue },
                       ["sunny", "partly-cloudy", "cloudy", "cloudy", "rainy", "snowy", "rainy"])
        XCTAssertEqual(forecast.days.first?.high, 9)
        XCTAssertEqual(forecast.days.first?.low, -2)
        XCTAssertEqual(forecast.days[2].high, -2)
        XCTAssertEqual(forecast.days[5].precipitation, 90)
        XCTAssertTrue(forecast.days[4].description.contains("傘"))
        XCTAssertEqual(forecast.hours.count, 168)
        let hour = try XCTUnwrap(forecast.hours.first)
        XCTAssertEqual(hour.weather?.rawValue, "snowy")
        XCTAssertEqual(hour.temperature, -1)
        XCTAssertEqual(hour.precipitation, 35)
        XCTAssertEqual(hour.humidity, 51)
        XCTAssertEqual(hour.windSpeed, 5)
    }

    func testTodayStartsAtNextForecastIncludingMidnightAndOtherDaysAreIndependent() throws {
        let forecast = try Forecast(raw: winterForecast(), placeID: "35.68,139.65")
        let now = try Date("2026-12-31T13:30:00Z", strategy: .iso8601)
        let today = forecast.hours(for: "2026-12-31", now: now)
        XCTAssertEqual(today.count, 24)
        XCTAssertEqual(today.first?.time, "2026-12-31T23:00")
        XCTAssertEqual(today.last?.time, "2027-01-01T22:00")
        let tomorrow = forecast.hours(for: "2027-01-01", now: now)
        XCTAssertEqual(tomorrow.first?.time, "2027-01-01T00:00")
        XCTAssertEqual(tomorrow.last?.time, "2027-01-01T23:00")
        XCTAssertEqual(forecast.hours(for: "2026-12-31", now: now.addingTimeInterval(-1800)).first?.time, "2026-12-31T22:00")
        XCTAssertTrue(forecast.hours(for: nil, now: now).isEmpty)
        XCTAssertEqual(forecast.selectedDate(nil, today: "2027-01-01"), "2027-01-01")
        XCTAssertEqual(forecast.selectedDate("2027-01-02", today: "2027-01-01"), "2027-01-02")
        XCTAssertEqual(forecast.selectedDate("2021-03-22", today: "2026-12-30"), "2026-12-31")
        let visible = try XCTUnwrap(forecast.from(today: "2027-01-01"))
        XCTAssertEqual(visible.days.count, 6)
        XCTAssertEqual(visible.hours.count, 144)
        XCTAssertNil(forecast.from(today: "2027-01-07"))
    }

    func testMissingValuesAreNotZeroAndMalformedDatesOrForeignUnitsNeverBecomeForecasts() throws {
        var raw = winterForecast()
        raw["daily"]["precipitation_probability_max"] = [.null, 0]
        raw["hourly"]["relative_humidity_2m"] = [false, 101]
        raw["hourly"]["temperature_2m"] = ["25"]
        let forecast = try Forecast(raw: raw, placeID: "p")
        XCTAssertNil(forecast.days.first?.precipitation)
        XCTAssertEqual(forecast.days[1].precipitation, 0)
        XCTAssertNil(forecast.days.last?.precipitation)
        XCTAssertNil(forecast.hours.first?.temperature)
        XCTAssertNil(forecast.hours[1].humidity)
        raw.fields.removeValue(forKey: "hourly")
        XCTAssertTrue(try Forecast(raw: raw, placeID: "p").hours.isEmpty)
        for times: J in [[], ["2026-02-29"], ["2026-12-31", "2027-01-02"], ["2026-12-31", "2026-12-31"]] {
            raw["daily"]["time"] = times
            XCTAssertThrowsError(try Forecast(raw: raw, placeID: "p"))
        }
        raw = winterForecast()
        raw["hourly_units"]["wind_speed_10m"] = "m/s"
        XCTAssertThrowsError(try Forecast(raw: raw, placeID: "p"))
        raw = winterForecast()
        raw["daily_units"]["temperature_2m_min"] = "°F"
        XCTAssertThrowsError(try Forecast(raw: raw, placeID: "p"))
        raw = winterForecast()
        raw["timezone"] = "UTC"
        XCTAssertThrowsError(try Forecast(raw: raw, placeID: "p"))
        XCTAssertThrowsError(try Forecast(raw: ["daily": ["time": ["2026-12-31"]]], placeID: "p"))
    }

    func testHourDatesInterpretExplicitOffsetsAndIgnoreBadTimes() throws {
        var raw = winterForecast()
        raw["hourly"]["time"] = ["2026-12-31T16:00:00.000Z", "2026-12-31T24:00", "2027-01-01T00:00",
                                 "2026-12-31T15:00:00Z", "2026-12-31T03:01", "2027-01-01T00:00+08:00"]
        let data = try Forecast(raw: raw, placeID: "p")
        XCTAssertEqual(data.hours.map(\.time), ["2027-01-01T00:00", "2027-01-01T01:00"])
    }

    func testAgeBoundariesMatchWeatherCache() {
        XCTAssertEqual(WeatherAge(timestamp: 1, now: 0), .expired)
        XCTAssertEqual(WeatherAge(timestamp: .nan, now: 0), .expired)
        XCTAssertEqual(WeatherAge(timestamp: 0, now: 1_800_000), .fresh)
        XCTAssertEqual(WeatherAge(timestamp: 0, now: 1_800_001), .stale)
        XCTAssertEqual(WeatherAge(timestamp: 0, now: 43_200_000), .stale)
        XCTAssertEqual(WeatherAge(timestamp: 0, now: 43_200_001), .expired)
    }

    func testOnlyRoundedCoordinatesAreUsedInRequestsAndStorage() throws {
        XCTAssertEqual(try WeatherPoint(latitude: 1.005, longitude: -1.005).id, "1.00,-1.00")
        XCTAssertEqual(try WeatherPoint(latitude: -0.125, longitude: 0.125).id, "-0.13,0.13")
        XCTAssertEqual(try WeatherPoint(latitude: -0.006, longitude: 180).id, "-0.01,180.00")
        XCTAssertThrowsError(try WeatherPoint(latitude: 90.001, longitude: 0))
        XCTAssertThrowsError(try WeatherPoint(latitude: 0, longitude: .nan))
        let point = try WeatherPoint(latitude: 35.6762, longitude: 139.6503)
        let url = try WeatherService.forecastURL(point)
        XCTAssertEqual(point, WeatherPlace.tokyo.point)
        XCTAssertEqual(url.host, "api.open-meteo.com")
        let query = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems)
        let items = Dictionary(uniqueKeysWithValues: query.map { ($0.name, $0.value ?? "") })
        XCTAssertEqual(items["timezone"], "Asia/Tokyo")
        XCTAssertEqual(items["latitude"], "35.68")
        XCTAssertEqual(items["longitude"], "139.65")
        XCTAssertEqual(items["wind_speed_unit"], "kmh")
        XCTAssertEqual(items["temperature_unit"], "celsius")
        XCTAssertEqual(items["forecast_days"], "7")
        XCTAssertTrue(items["hourly"]?.contains("relative_humidity_2m") == true)
    }

    func testManualCitySearchEscapesQueryAndDiscardsUnsafeOrDuplicateRows() throws {
        let url = try WeatherService.searchURL("  神戸&x=1+2 ")
        XCTAssertEqual(url.host, "geocoding-api.open-meteo.com")
        let query = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems)
        XCTAssertEqual(query.first(where: { $0.name == "name" })?.value, "神戸&x=1+2")
        XCTAssertFalse(url.absoluteString.contains("+"))
        XCTAssertNil(query.first(where: { $0.name == "x" }))
        XCTAssertThrowsError(try WeatherService.searchURL("  京 "))
        XCTAssertThrowsError(try WeatherService.searchURL("東\n京"))
        let city: J = ["name": "神戸市", "admin1": "兵庫県", "country": "日本", "latitude": 34.6913, "longitude": 135.1829]
        var invalid = city
        invalid["name"] = "改行\n不可"
        let found = try WeatherPlace.candidates(["results": .array([invalid, city, city, [:], .null])])
        XCTAssertEqual(found.count, 1)
        XCTAssertEqual(found.first?.point.id, "34.69,135.18")
        XCTAssertEqual(found.first?.name, "神戸市 ・ 兵庫県 ・ 日本")
        XCTAssertTrue(try WeatherPlace.candidates([:]).isEmpty)
        XCTAssertThrowsError(try WeatherPlace.candidates(["results": false]))
    }
}


extension WeatherTests {
    func testAllElevenWebLinesAndDisablingPreservesSettings() throws {
        var data = Payload.empty
        try TrainSettings.setEnabled(true, expected: false, in: &data)
        let ids = ["yamanote", "chuo", "sobu", "keihin-tohoku", "shonan-shinjuku", "ginza",
                   "marunouchi", "hibiya", "tozai", "den-en-toshi", "toyoko"]
        for id in ids { try TrainSettings.register(id, in: &data) }
        let rows = data["settings"]["trainDelay"]["monitoredLines"].items
        XCTAssertEqual(rows.compactMap { $0["lineId"].string }, ids)
        XCTAssertEqual(rows[6], ["lineId": "marunouchi", "lineName": "丸ノ内線", "company": "東京メトロ"])
        XCTAssertThrowsError(try TrainSettings.register("yamanote", in: &data))
        XCTAssertThrowsError(try TrainSettings.register("no-such-line", in: &data))
        try TrainSettings.setEnabled(false, expected: true, in: &data)
        XCTAssertFalse(try TrainSettings(data).enabled)
        XCTAssertEqual(try TrainSettings(data).registered, rows)
        XCTAssertThrowsError(try TrainSettings.register("ginza", in: &data))
    }

    func testTrainEditsUseLatestSnapshotAndUnknownFieldsSurvive() throws {
        let other: J = ["lineId": "other", "lineName": "支線", "company": "別会社", "sections": ["一部"], "future": 123]
        var data = Payload.empty
        data["settings"]["trainDelay"] = ["enabled": true, "monitoredLines": .array([other]), "keep": "設定"]
        try TrainSettings.register("tozai", in: &data)
        let added = try XCTUnwrap(try TrainSettings(data).registered.last)
        let saved = data
        data["settings"]["trainDelay"]["monitoredLines"].items[1]["sections"] = ["変更後"]
        XCTAssertThrowsError(try TrainSettings.unregister(added, in: &data))
        XCTAssertEqual(data["settings"]["trainDelay"]["monitoredLines"].items.count, 2)
        data = saved
        try TrainSettings.unregister(added, in: &data)
        XCTAssertEqual(data["settings"]["trainDelay"]["monitoredLines"], .array([other]))
        XCTAssertEqual(data["settings"]["trainDelay"]["keep"], "設定")
        XCTAssertThrowsError(try TrainSettings.setEnabled(true, expected: false, in: &data))
        for invalid: J in ["壊れた配列", [[:]], .array([other, other])] {
            data["settings"]["trainDelay"]["monitoredLines"] = invalid
            XCTAssertThrowsError(try TrainSettings.register("chuo", in: &data))
            XCTAssertEqual(data["settings"]["trainDelay"]["monitoredLines"], invalid)
        }
    }
}


extension WeatherTests {
    private func start() throws -> Date {
        try Date("2026-12-31T13:30:00Z", strategy: .iso8601)
    }

    private func session(_ access: DailyStore.Access = .offline) async throws -> DailyStore {
        let url = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        addTeardownBlock { try? FileManager.default.removeItem(at: url) }
        let store = try await DailyStore.open(uid: "synthetic-weather", profiles: ProfileStore(directory: url), access: access)
        await store.refreshClock(try start())
        return store
    }

    func testLocalChoiceAndForecastRejectDelayedResultsAfterResetAndReselect() throws {
        var local: J = ["other": 1]
        let initial = try WeatherSelection(local)
        XCTAssertFalse(initial.accepted)
        XCTAssertEqual(initial.place.name, "東京")
        let point = try WeatherPoint(latitude: 35.6762, longitude: 139.6503)
        let place = WeatherPlace(point: point)
        try initial.select(place, preload: true, in: &local)
        let first = try WeatherSelection(local)
        XCTAssertTrue(first.preload)
        XCTAssertThrowsError(try initial.reset(in: &local))
        let now = try start()
        let forecast = try Forecast(raw: winterForecast(), placeID: point.id)
        try WeatherCache.store(forecast, for: first, at: now, in: &local)
        try WeatherCache.storeName("架空市", for: first, at: now, in: &local)
        let text = String(decoding: try JSONEncoder().encode(local), as: UTF8.self)
        XCTAssertFalse(text.contains("35.6762"))
        XCTAssertFalse(text.contains("35.67435"))
        let later = now.addingTimeInterval(12 * 3600)
        let cached = try XCTUnwrap(WeatherCache.read(local, for: first, now: later))
        XCTAssertEqual(cached.forecast.days.count, 6)
        XCTAssertEqual(cached.forecast.hours.count, 144)
        XCTAssertEqual(cached.age, .stale)
        XCTAssertNil(WeatherCache.read(local, for: first, now: later.addingTimeInterval(1)))
        XCTAssertNil(WeatherCache.read(local, for: first, now: now.addingTimeInterval(-1)))
        try first.reset(in: &local)
        XCTAssertEqual(local, ["other": 1])
        try initial.select(place, preload: false, in: &local)
        XCTAssertThrowsError(try WeatherCache.store(forecast, for: first, at: later, in: &local))
        XCTAssertThrowsError(try WeatherCache.storeName("古い市", for: first, at: later, in: &local))
        XCTAssertNil(WeatherCache.read(local, for: try WeatherSelection(local), now: later))
        XCTAssertNil(WeatherCache.name(local, point: point, now: later))
    }

    func testLocationNamesAreBoundedByCountAndAge() throws {
        var local: J = [:]
        let start = try start()
        for i in 0..<11 {
            let point = try WeatherPoint(latitude: 35, longitude: Double(139 + i))
            try WeatherSelection(local).select(WeatherPlace(point: point), preload: false, in: &local)
            try WeatherCache.storeName("地域\(i)", for: WeatherSelection(local), at: start, in: &local)
        }
        let point = try WeatherPoint(latitude: 35, longitude: 149)
        XCTAssertNil(WeatherCache.name(local, point: try WeatherPoint(latitude: 35, longitude: 139), now: start))
        XCTAssertNil(WeatherCache.name(local, point: point, now: start.addingTimeInterval(-1)))
        XCTAssertEqual(WeatherCache.name(local, point: point, now: start.addingTimeInterval(30 * 86400)), "地域10")
        XCTAssertNil(WeatherCache.name(local, point: point, now: start.addingTimeInterval(31 * 86400)))
    }

    func testCorruptLocationCannotAuthorizeSending() throws {
        for corrupt: J in [.null, true, [:], ["point": "35.678,139.650", "revision": "malformed", "preload": true]] {
            XCTAssertThrowsError(try WeatherSelection(["weatherLocation": corrupt]))
        }
    }
}


@MainActor
private final class WeatherGate {
    let started = XCTestExpectation(description: "固定応答を保留")
    private var next: CheckedContinuation<Void, Never>?

    func pause() async {
        await withCheckedContinuation { continuation in
            next = continuation
            started.fulfill()
        }
    }

    func resume() {
        next?.resume()
        next = nil
    }
}

@MainActor
private func fixedService(
    request: @escaping @MainActor (URL) async throws -> J = { _ in winterForecast() },
    locate: @escaping @MainActor () async throws -> WeatherPoint = { throw WeatherError.permission },
    reverse: @escaping @MainActor (WeatherPoint) async throws -> String? = { _ in XCTFail("不要な地名取得"); return nil }
) -> WeatherService {
    WeatherService(request: request, locate: locate, reverse: reverse)
}

extension WeatherTests {
    @MainActor
    private func choose(_ store: DailyStore, _ place: WeatherPlace = .tokyo, preload: Bool = false) async throws {
        try await store.editLocal { local in
            try WeatherSelection(local).select(place, preload: preload, in: &local)
        }
    }

    @MainActor
    func testNoConsentAndLocalOnlyPreventEveryAutomaticRequest() async throws {
        for access in [DailyStore.Access.offline, .localOnly] {
            let store = try await session(access)
            var requests = 0
            let client = fixedService(request: { _ in requests += 1; return winterForecast() })
            let flow = WeatherFlow(store: store, service: client)
            await flow.refresh(.manual)
            await flow.refresh(.automatic)
            await WeatherPreload.run(store: store, service: client)
            XCTAssertEqual(requests, 0)
            XCTAssertEqual(store.local, [:])
            try await choose(store, preload: false)
            await WeatherPreload.run(store: store, service: client)
            XCTAssertEqual(requests, 0)
            try await choose(store, preload: true)
            try await store.edit { $0["settings"]["visibleFeatures"]["weather"] = false }
            await WeatherPreload.run(store: store, service: client)
            await flow.refresh(.automatic)
            XCTAssertEqual(requests, 0)
            try await store.edit { $0["settings"]["visibleFeatures"]["weather"] = true }
            await WeatherPreload.run(store: store, service: client)
            await flow.refresh(.automatic)
            XCTAssertEqual(requests, store.isLocalOnly ? 0 : 1)
            await flow.refresh(.manual)
            XCTAssertEqual(requests, store.isLocalOnly ? 1 : 2)
            XCTAssertEqual(flow.visibleForecast?.placeID, "35.68,139.65")
        }
    }

    @MainActor
    func testLocationDenialKeepsManualChoiceAndRequiresConfirmationForCoordinates() async throws {
        let store = try await session()
        let denied = WeatherChooser(store: store, service: fixedService())
        await denied.locate()
        XCTAssertNil(denied.current)
        XCTAssertTrue(denied.problem?.contains("許可") == true)
        XCTAssertEqual(try WeatherSelection(store.local).place.name, "東京")
        let client = fixedService(request: { _ in XCTFail("確認前に外部に送った"); return [:] }, locate: {
            try WeatherPoint(latitude: 34.6913, longitude: 135.1829)
        })
        let allowed = WeatherChooser(store: store, service: client)
        await allowed.locate()
        XCTAssertEqual(allowed.current?.point.id, "34.69,135.18")
        XCTAssertNil(allowed.current?.name)
        XCTAssertEqual(store.local, [:])
    }

    @MainActor
    func testLateSearchAndPermissionAnswersDoNotPresentOldChoices() async throws {
        let store = try await session()
        let gate = WeatherGate()
        let client = fixedService(request: { _ in
            await gate.pause()
            return ["results": [["name": "旧市", "latitude": 33, "longitude": 131]]]
        }, locate: {
            store.invalidate()
            return WeatherPlace.tokyo.point
        })
        let chooser = WeatherChooser(store: store, service: client)
        let job = Task { await chooser.search("旧市") }
        await fulfillment(of: [gate.started], timeout: 3)
        chooser.cancel()
        gate.resume()
        await job.value
        XCTAssertTrue(chooser.results.isEmpty)
        XCTAssertFalse(chooser.loading)
        await chooser.locate()
        XCTAssertNil(chooser.current)
        XCTAssertNil(chooser.problem)
    }

    @MainActor
    func testStaleForecastSurvivesFailureAndRetryDoesNotDirtySyncedData() async throws {
        let store = try await session()
        var offline = false
        var requests = 0
        let client = fixedService(request: { _ in
            requests += 1
            if offline { throw URLError(.notConnectedToInternet, userInfo: [NSLocalizedDescriptionKey: "非公開情報"]) }
            return winterForecast()
        })
        try await choose(store)
        let flow = WeatherFlow(store: store, service: client)
        await flow.refresh(.automatic)
        XCTAssertEqual(flow.visibleForecast?.days.count, 7)
        let before = store.local
        store.refreshClock(try start().addingTimeInterval(1800))
        await flow.refresh(.automatic)
        XCTAssertEqual(requests, 1)
        offline = true
        store.refreshClock(try start().addingTimeInterval(1801))
        await flow.refresh(.automatic)
        XCTAssertEqual(requests, 2)
        XCTAssertNotNil(flow.problem)
        XCTAssertFalse(flow.problem?.contains("非公開情報") == true)
        XCTAssertEqual(flow.visibleForecast?.days.count, 7)
        XCTAssertEqual(store.local, before)
        offline = false
        await flow.refresh(.manual)
        XCTAssertEqual(requests, 3)
        XCTAssertNil(flow.problem)
        XCTAssertNotEqual(store.local, before)
        XCTAssertEqual(store.revision, 0)
        XCTAssertFalse(store.hasLocalChanges)
        XCTAssertEqual(store.data, Payload.empty)
        store.refreshClock(try start().addingTimeInterval(50_000))
        XCTAssertNil(flow.visibleForecast)
    }

    @MainActor
    func testLateNameDoesNotDelayForecastOrAdvanceItsAgeAndIsNotRequestedForManualPlace() async throws {
        let store = try await session()
        let point = try WeatherPoint(latitude: 34.6913, longitude: 135.1829)
        try await choose(store, WeatherPlace(point: point))
        let gate = WeatherGate()
        var reverseCalls = 0
        let client = fixedService(reverse: { rounded in
            XCTAssertEqual(rounded.id, "34.69,135.18")
            reverseCalls += 1
            await gate.pause()
            return "架空市"
        })
        let flow = WeatherFlow(store: store, service: client)
        let job = Task { await flow.refresh(.automatic) }
        await fulfillment(of: [gate.started], timeout: 3)
        for _ in 0..<100 where flow.visibleForecast == nil { try await Task.sleep(for: .milliseconds(5)) }
        XCTAssertEqual(flow.visibleForecast?.placeID, "34.69,135.18")
        XCTAssertEqual(flow.label, "34.69, 135.18")
        let saved = store.local["weatherForecast"]
        store.refreshClock(try start().addingTimeInterval(60))
        gate.resume()
        await job.value
        XCTAssertEqual(flow.label, "架空市")
        XCTAssertEqual(store.local["weatherForecast"], saved)
        await flow.refresh(.manual)
        try await choose(store, WeatherPlace(point: point, name: "選択した地域"))
        await flow.refresh(.manual)
        XCTAssertEqual(flow.label, "選択した地域")
        XCTAssertEqual(reverseCalls, 1)
    }

    @MainActor
    func testOldForecastIsNeverShownAfterPlaceChangeCancelOrSessionReplacement() async throws {
        for change in ["location", "cancel", "logout", "hidden", "reselect"] {
            let store = try await session()
            try await choose(store)
            let gate = WeatherGate()
            let flow = WeatherFlow(store: store, service: fixedService(request: { _ in await gate.pause(); return winterForecast() }))
            let job = Task { await flow.refresh(.automatic) }
            await fulfillment(of: [gate.started], timeout: 3)
            switch change {
            case "location": try await choose(store, WeatherPlace(point: try WeatherPoint(latitude: 34, longitude: 135), name: "別の市"))
            case "reselect": try await choose(store)
            case "cancel": job.cancel()
            case "hidden": try await store.edit { $0["settings"]["visibleFeatures"]["weather"] = false }
            default: store.invalidate()
            }
            gate.resume()
            await job.value
            XCTAssertNil(flow.visibleForecast, change)
            XCTAssertNil(store.local.fields["weatherForecast"], change)
            XCTAssertNil(flow.problem, change)
            XCTAssertFalse(flow.loading, change)
        }
    }

    @MainActor
    func testTimeoutAndExpiredForecastDoNotPoisonCache() async throws {
        let store = try await session()
        try await choose(store)
        var service = fixedService(request: { _ in try await Task.sleep(for: .seconds(10)); return winterForecast() })
        service.timeout = .milliseconds(20)
        let slow = WeatherFlow(store: store, service: service)
        await slow.refresh(.automatic)
        XCTAssertTrue(slow.problem?.contains("時間") == true)
        XCTAssertNil(slow.visibleForecast)
        store.refreshClock(try start().addingTimeInterval(9 * 86400))
        let old = WeatherFlow(store: store, service: fixedService())
        await old.refresh(.manual)
        XCTAssertNotNil(old.problem)
        XCTAssertNil(store.local.fields["weatherForecast"])
    }
}


/// このセッションに限り、ホスト・パスにかかわらず HTTP を遮断する。
private final class WeatherProtocol: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        guard let url = request.url, url.host == "geocoding-api.open-meteo.com" else {
            XCTFail("許可していない送信先")
            client?.urlProtocol(self, didFailWithError: URLError(.badURL))
            return
        }
        XCTAssertEqual(request.httpMethod, "GET")
        XCTAssertNil(request.value(forHTTPHeaderField: "Cookie"))
        XCTAssertNil(request.value(forHTTPHeaderField: "Authorization"))
        XCTAssertEqual(request.value(forHTTPHeaderField: "Accept"), "application/json")
        let key = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first?.value
        let status = key == "http" ? 503 : 200
        let mime = key == "html" ? "text/html" : "application/json"
        let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1",
                                       headerFields: ["Content-Type": mime])!
        if key == "redirect" {
            let next = URL(string: "https://other.invalid")!
            let redirect = HTTPURLResponse(url: url, statusCode: 307, httpVersion: "HTTP/1.1",
                                           headerFields: ["Location": next.absoluteString])!
            client?.urlProtocol(self, wasRedirectedTo: URLRequest(url: next), redirectResponse: redirect)
            return
        }
        let data: Data
        switch key {
        case "oversize": data = Data(repeating: 32, count: 262_145) + Data("{}".utf8)
        case "utf8": data = Data([0xff, 0x80])
        case "duplicate": data = Data(#"{"name":1,"name":2}"#.utf8)
        case "empty": data = Data("null".utf8)
        default: data = Data(#"{"results":[]}"#.utf8)
        }
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: data)
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}

extension WeatherTests {
    func testRequestUsesOnlyOpenMeteoAndAcceptsBoundedJSON() async throws {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [WeatherProtocol.self]
        let ok = try await WeatherHTTP.get(WeatherService.searchURL("synthetic"), configuration: configuration)
        XCTAssertEqual(ok, ["results": []])
        for key in ["http", "html", "oversize", "utf8", "duplicate", "empty", "redirect", "host"] {
            let url = key == "host" ? URL(string: "https://other.invalid")! : try WeatherService.searchURL(key)
            do {
                _ = try await WeatherHTTP.get(url, configuration: configuration)
                XCTFail("不正な応答を受理した \(key)")
            } catch {}
        }
    }

    func testLocationPermissionAndSinglePositionValidationWithoutDeviceServices() throws {
        XCTAssertEqual(WeatherLocation.action(for: .notDetermined), .request)
        XCTAssertEqual(WeatherLocation.action(for: .restricted), .deny)
        XCTAssertEqual(WeatherLocation.action(for: .denied), .deny)
        XCTAssertEqual(WeatherLocation.action(for: .authorizedWhenInUse), .locate)
        let now = try start()
        func sample(_ accuracy: Double, _ seconds: TimeInterval) -> CLLocation {
            CLLocation(coordinate: .init(latitude: 35.6749, longitude: 139.64999), altitude: 0,
                       horizontalAccuracy: accuracy, verticalAccuracy: -1, timestamp: now.addingTimeInterval(seconds))
        }
        XCTAssertEqual(try WeatherLocation.point(from: sample(200, -10), now: now).id, "35.67,139.65")
        XCTAssertThrowsError(try WeatherLocation.point(from: sample(-1, -10), now: now))
        XCTAssertThrowsError(try WeatherLocation.point(from: sample(200, -601), now: now))
        XCTAssertThrowsError(try WeatherLocation.point(from: sample(200, 10), now: now))
    }
}

extension WeatherTests {
    @MainActor
    func testForecastAdaptsToNarrowWidthAndAccessibilityText() throws {
        let forecast = try Forecast(raw: winterForecast(), placeID: "p")
        let now = try start()
        func render(_ width: CGFloat, _ size: DynamicTypeSize, _ scheme: ColorScheme) throws -> UIImage {
            let view = ForecastSections(forecast: forecast, now: now)
                .padding().background(DailyTheme.background)
                .environment(\.locale, Locale(identifier: "ja_JP"))
                .environment(\.colorScheme, scheme)
                .environment(\.dynamicTypeSize, size)
            let renderer = ImageRenderer(content: view)
            // 計測は全 24 件・指定幅のまま。スクロール全体を 1 枚にする大文字の添付だけ半解像度にする。
            renderer.proposedSize = .init(width: width, height: nil)
            renderer.scale = size.isAccessibilitySize ? 0.5 : 1
            return try XCTUnwrap(renderer.uiImage)
        }
        let wide = try render(840, .large, .light)
        let narrow = try render(320, .large, .light)
        let large = try render(320, .accessibility2, .dark)
        XCTAssertEqual(narrow.size.width, 320, accuracy: 1)
        XCTAssertEqual(large.size.width, 320, accuracy: 1)
        XCTAssertLessThan(wide.size.height, narrow.size.height)
        XCTAssertLessThan(narrow.size.height, large.size.height)
        for (name, image) in [("wide", wide), ("narrow", narrow), ("large", large)] {
            guard let png = image.pngData() else {
                XCTFail("予報が画面に収まりません。\(name) \(image.size)")
                continue
            }
            let snapshot = XCTAttachment(data: png, uniformTypeIdentifier: "public.png")
            snapshot.name = "weather-\(name)"
            snapshot.lifetime = .keepAlways
            add(snapshot)
        }
    }

    @MainActor
    func testHostRefusesLiveClientsWithoutTouchingSystemServices() async throws {
        let store = try await session()
        try await choose(store)
        guard AppLaunch.current == .testHost else { return XCTFail("実サービスは利用不可") }
        let service = EnvironmentValues().weatherService
        let flow = WeatherFlow(store: store, service: service)
        await flow.refresh(.manual)
        XCTAssertNil(flow.visibleForecast)
        XCTAssertTrue(flow.problem?.contains("利用できません") == true)
    }
}

extension WeatherTests {
    @MainActor
    func testCorruptConsentOrVisibilityCannotStartPreloadOrReverseGeocode() async throws {
        let store = try await session()
        try await choose(store, preload: true)
        let before = store.local
        try await store.editLocal { $0["weatherLocation"].fields.removeValue(forKey: "name") }
        XCTAssertThrowsError(try WeatherSelection(store.local))
        var calls = 0
        let client = fixedService(request: { _ in calls += 1; return winterForecast() },
                                  reverse: { _ in calls += 1; return "市" })
        await WeatherPreload.run(store: store, service: client)
        try await store.editBoth { data, local in
            local = before
            data["settings"]["visibleFeatures"]["weather"] = "false"
        }
        await WeatherPreload.run(store: store, service: client)
        XCTAssertEqual(calls, 0)
    }

    @MainActor
    func testFreshPreloadAndPageShareOneForecastAndDoNotAcquireLocation() async throws {
        let store = try await session()
        try await choose(store, preload: true)
        let gate = WeatherGate()
        var requests = 0
        let service = fixedService(request: { _ in
            requests += 1
            if requests == 1 { await gate.pause() }
            return winterForecast()
        }, locate: { XCTFail("保存した地点の先読み時に位置を取得した"); throw WeatherError.position })
        let preload = Task { await WeatherPreload.run(store: store, service: service) }
        await fulfillment(of: [gate.started], timeout: 2)
        let page = WeatherFlow(store: store, service: service)
        let display = Task { await page.refresh(.automatic) }
        for _ in 0..<20 where !page.loading { await Task.yield() }
        gate.resume()
        await preload.value
        await display.value
        XCTAssertEqual(requests, 1)
        XCTAssertEqual(page.visibleForecast?.placeID, "35.68,139.65")
        XCTAssertEqual(store.revision, 0)
    }

    @MainActor
    func testStopWhileWaitingForPreloadDiscardsLateResultAndAllowsRetry() async throws {
        let store = try await session()
        try await choose(store, preload: true)
        let gate = WeatherGate()
        let released = expectation(description: "応答を待たずに画面の取得を終了")
        let delivered = expectation(description: "中止後に固定応答を返す")
        var requests = 0
        let service = fixedService(request: { _ in
            requests += 1
            if requests == 1 {
                await gate.pause()
                XCTAssertTrue(Task.isCancelled)
                delivered.fulfill()
                return winterForecast()
            }
            var retry = winterForecast()
            retry["daily"]["temperature_2m_max"].items[0] = 22
            return retry
        })
        let preload = Task { await WeatherPreload.run(store: store, service: service) }
        await fulfillment(of: [gate.started], timeout: 2)
        let page = WeatherFlow(store: store, service: service)
        let display = Task {
            await page.refresh(.automatic)
            released.fulfill()
        }
        for _ in 0..<20 where !page.loading { await Task.yield() }
        XCTAssertTrue(page.loading)
        display.cancel()
        page.cancelSharedPreload()
        await fulfillment(of: [released], timeout: 2)
        XCTAssertFalse(page.loading)
        XCTAssertNil(page.problem)
        await page.refresh(.manual)
        XCTAssertEqual(requests, 2)
        XCTAssertEqual(page.visibleForecast?.days.first?.high, 22)
        gate.resume()
        await fulfillment(of: [delivered], timeout: 2)
        await preload.value
        await display.value
        XCTAssertEqual(page.visibleForecast?.days.first?.high, 22)
    }

    @MainActor
    func testStoppedPreloadStaysStoppedAcrossPagesAndLeavesOtherSessionAlone() async throws {
        let store = try await session()
        let other = try await session()
        try await choose(store, preload: true)
        let selection = store.local
        try await other.editLocal { $0 = selection }
        let gate = WeatherGate()
        let otherGate = WeatherGate()
        let service = fixedService(request: { _ in await gate.pause(); return winterForecast() })
        let otherService = fixedService(request: { _ in await otherGate.pause(); return winterForecast() })
        let preload = Task { await WeatherPreload.run(store: store, service: service) }
        let independent = Task { await WeatherPreload.run(store: other, service: otherService) }
        await fulfillment(of: [gate.started, otherGate.started], timeout: 2)
        let client = fixedService(request: { _ in XCTFail("中止後の自動再取得"); return winterForecast() })
        let page = WeatherFlow(store: store, service: client)
        let second = WeatherFlow(store: store, service: client)
        let display = Task { await page.refresh(.automatic) }
        let waiting = Task { await second.refresh(.automatic) }
        for _ in 0..<20 where !page.loading || !second.loading { await Task.yield() }
        XCTAssertTrue(page.loading && second.loading)
        display.cancel()
        page.cancelSharedPreload()
        gate.resume()
        otherGate.resume()
        await preload.value
        await independent.value
        await display.value
        await waiting.value
        XCTAssertEqual(store.local, selection)
        XCTAssertNil(second.visibleForecast)
        XCTAssertEqual(WeatherFlow(store: other, service: otherService).visibleForecast?.days.first?.high, 9)
    }

    @MainActor
    func testLeavingWhileWaitingDoesNotCancelAuthorizedPreload() async throws {
        let store = try await session()
        try await choose(store, preload: true)
        let gate = WeatherGate()
        let service = fixedService(request: { _ in await gate.pause(); return winterForecast() })
        let preload = Task { await WeatherPreload.run(store: store, service: service) }
        await fulfillment(of: [gate.started], timeout: 2)
        let page = WeatherFlow(store: store, service: service)
        let display = Task { await page.refresh(.automatic) }
        for _ in 0..<20 where !page.loading { await Task.yield() }
        XCTAssertTrue(page.loading)
        display.cancel()
        gate.resume()
        await preload.value
        await display.value
        XCTAssertEqual(page.visibleForecast?.days.first?.high, 9)
    }

    @MainActor
    func testNewerExplicitRefreshWinsEvenAtSamePointAndTimestamp() async throws {
        let store = try await session()
        try await choose(store)
        let gate = WeatherGate()
        let older = WeatherFlow(store: store, service: fixedService(request: { _ in await gate.pause(); return winterForecast() }))
        let pending = Task { await older.refresh(.manual) }
        await fulfillment(of: [gate.started], timeout: 2)
        let newer = WeatherFlow(store: store, service: fixedService(request: { _ in
            var data = winterForecast()
            data["daily"]["temperature_2m_max"].items[0] = 22
            return data
        }))
        await newer.refresh(.manual)
        gate.resume()
        await pending.value
        XCTAssertEqual(newer.visibleForecast?.days.first?.high, 22)
        XCTAssertEqual(older.visibleForecast?.days.first?.high, 22)
    }

    @MainActor
    func testReverseNameTimeoutKeepsCoordinatesWithForecastAndDiscardsLateName() async throws {
        let store = try await session()
        let point = try WeatherPoint(latitude: 35.1234, longitude: 134.344)
        try await choose(store, WeatherPlace(point: point))
        let gate = WeatherGate()
        var client = fixedService(reverse: { _ in await gate.pause(); return "期限切れの地名" })
        client.nameTimeout = .milliseconds(75)
        let flow = WeatherFlow(store: store, service: client)
        let job = Task { await flow.refresh(.automatic) }
        await fulfillment(of: [gate.started], timeout: 2)
        await job.value
        gate.resume()
        await Task.yield()
        XCTAssertEqual(flow.label, "35.12, 134.34")
        XCTAssertEqual(flow.visibleForecast?.placeID, "35.12,134.34")
        XCTAssertNil(flow.problem)
        XCTAssertNil(store.local.fields["weatherNames"])
    }
}


extension WeatherTests {
    func testGridClampsUnboundedProposalsBeforeConvertingColumnCount() {
        let grid = ForecastGrid(minimum: 94, spacing: 8)
        for width: CGFloat in [.greatestFiniteMagnitude, .infinity, -.infinity, .nan, 0, -40] {
            let result = grid.dimensions(for: width, cells: 7)
            XCTAssertTrue((0...880).contains(result.width))
            XCTAssertTrue((1...7).contains(result.columns))
        }
        XCTAssertEqual(grid.dimensions(for: 776, cells: 7).columns, 7)
        XCTAssertEqual(grid.dimensions(for: 256, cells: 7).columns, 2)
        XCTAssertEqual(grid.dimensions(for: 776, cells: 2).columns, 2)
    }
}

extension WeatherTests {
    @MainActor
    func testPendingPlaceRespectsVisibilityAndNewerChoicesAtSaveTime() async throws {
        let store = try await session()
        let draft = try WeatherPlaceDraft(expected: WeatherSelection(store.local), place: .tokyo)
        let before = store.local
        try await store.edit { $0["settings"]["visibleFeatures"]["weather"] = false }
        do {
            try await draft.save(to: store, preload: true)
            XCTFail("非表示のまま地点を保存した")
        } catch ProfileError.conflict {}
        XCTAssertEqual(store.local, before)

        try await store.edit { $0["settings"]["visibleFeatures"]["weather"] = true }
        try await draft.save(to: store, preload: true)
        XCTAssertTrue(try WeatherSelection(store.local).preload)
        try await choose(store, .tokyo, preload: false)
        let newer = store.local
        do {
            try await draft.save(to: store, preload: true)
            XCTFail("別ウィンドウの更新を上書きした")
        } catch ProfileError.conflict {}
        XCTAssertEqual(store.local, newer)
    }

    @MainActor
    func testPendingPlaceDoesNotEnablePreloadInLocalEdition() async throws {
        let store = try await session(.localOnly)
        let draft = try WeatherPlaceDraft(expected: WeatherSelection(store.local), place: .tokyo)
        try await draft.save(to: store, preload: true)
        let saved = try WeatherSelection(store.local)
        XCTAssertTrue(saved.accepted)
        XCTAssertFalse(saved.preload)
    }
}

extension WeatherTests {
    @MainActor
    func testHidingWeatherCancelsOnlyThisSessionsPreloadEvenAfterReenabling() async throws {
        let store = try await session()
        let other = try await session()
        try await choose(store, preload: true)
        try await choose(other, preload: true)
        let before = store.local
        let gate = WeatherGate()
        let separate = WeatherGate()
        let delivered = expectation(description: "先読みの遅延応答")
        let service = fixedService(request: { _ in
            await gate.pause()
            XCTAssertTrue(Task.isCancelled)
            delivered.fulfill()
            return winterForecast()
        })
        let independent = fixedService(request: { _ in await separate.pause(); return winterForecast() })
        let preload = Task { await WeatherPreload.run(store: store, service: service) }
        let second = Task { await WeatherPreload.run(store: other, service: independent) }
        await fulfillment(of: [gate.started, separate.started], timeout: 2)
        try await store.edit { $0["settings"]["visibleFeatures"]["weather"] = false }
        try await store.edit { $0["settings"]["visibleFeatures"]["weather"] = true }
        gate.resume()
        separate.resume()
        await fulfillment(of: [delivered], timeout: 2)
        await preload.value
        await second.value
        XCTAssertEqual(store.local, before)
        XCTAssertNotNil(WeatherFlow(store: other, service: independent).visibleForecast)
    }
}
