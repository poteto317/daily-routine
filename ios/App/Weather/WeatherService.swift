import Foundation

enum WeatherError: LocalizedError, Equatable {
    case permission, position, invalid, corrupt, query, timeout, failed, unavailable

    var errorDescription: String? {
        switch self {
        case .permission: "位置情報の許可がありません。地域を検索するか、設定でおおよその位置情報を許可してください。"
        case .position: "現在地を取得できませんでした。地域を検索することもできます。"
        case .invalid: "受け取ったデータを読み取れません。時間をおいて再試行してください。"
        case .corrupt: "保存した地域を読み取れません。送信を中止しました。"
        case .query: "地域名を2〜80文字で入力してください。"
        case .timeout: "時間内に取得できませんでした。通信状況を確認してください。"
        case .failed: "取得できませんでした。通信状況を確認して再試行してください。"
        case .unavailable: "この環境では外部サービスを利用できません。"
        }
    }
}

struct WeatherService {
    let request: @MainActor (URL) async throws -> J
    let locate: @MainActor () async throws -> WeatherPoint
    let reverse: @MainActor (WeatherPoint) async throws -> String?
    var timeout: Duration = .seconds(10)
    var nameTimeout: Duration = .seconds(3)

    static func forecastURL(_ point: WeatherPoint) throws -> URL {
        try makeURL(host: "api.open-meteo.com", path: "/v1/forecast", query: [
            ("latitude", point.latitudeText), ("longitude", point.longitudeText),
            ("timezone", "Asia/Tokyo"), ("forecast_days", "7"),
            ("daily", "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code"),
            ("hourly", "temperature_2m,precipitation_probability,relative_humidity_2m,wind_speed_10m,weather_code"),
            ("temperature_unit", "celsius"), ("wind_speed_unit", "kmh")
        ])
    }

    static func searchURL(_ text: String) throws -> URL {
        guard let name = WeatherPlace.clean(text), (2...80).contains(name.utf16.count) else { throw WeatherError.query }
        return try makeURL(host: "geocoding-api.open-meteo.com", path: "/v1/search",
                           query: [("name", name), ("language", "ja"), ("count", "10"), ("format", "json")])
    }

    private static func makeURL(host: String, path: String, query: [(String, String)]) throws -> URL {
        var parts = URLComponents()
        parts.scheme = "https"
        parts.host = host
        parts.path = path
        parts.queryItems = query.map { URLQueryItem(name: $0.0, value: $0.1) }
        parts.percentEncodedQuery = parts.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
        guard let url = parts.url else { throw WeatherError.invalid }
        return url
    }
}

extension WeatherService {
    /// 試験用ホストは注入された固定応答だけを使用し、システムの位置確認も起動しない。
    static let live: Self = {
        let blocked = Self(request: { _ in throw WeatherError.unavailable },
                           locate: { throw WeatherError.unavailable }, reverse: { _ in throw WeatherError.unavailable })
        guard AppLaunch.current != .testHost else { return blocked }
        #if DEBUG && targetEnvironment(simulator) && !LOCAL_ONLY
        if case .uiTest = AppLaunch.current { return blocked }
        #endif
        return Self(request: { try await WeatherHTTP.get($0) },
                    locate: { try await WeatherLocation().read() }, reverse: { try await WeatherLocation.city($0) })
    }()
}
