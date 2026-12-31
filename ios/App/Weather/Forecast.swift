import Foundation

enum WeatherSky: String, Sendable {
    case sunny, partlyCloudy = "partly-cloudy", cloudy, rainy, snowy

    /// src/features/weather/api/weatherCode.ts と同じ分類。観測値自体が無い場合は nil。
    init(code: Int) {
        switch code {
        case 0: self = .sunny
        case 2, 3: self = .cloudy
        case 71...77, 85...86: self = .snowy
        case 51...67, 80...82, 95...99: self = .rainy
        default: self = .partlyCloudy
        }
    }

    var label: String {
        switch self {
        case .sunny: "晴れ"
        case .partlyCloudy: "晴れ時々曇り"
        case .cloudy: "曇り"
        case .rainy: "雨"
        case .snowy: "雪"
        }
    }

    var description: String {
        switch self {
        case .sunny: "快晴です。お出かけ日和ですね！"
        case .partlyCloudy: "晴れたり曇ったりです。"
        case .cloudy: "曇りです。傘は不要でしょう。"
        case .rainy: "雨が降ります。傘をお忘れなく。"
        case .snowy: "雪が降ります。暖かい服装で。"
        }
    }
}

struct Forecast: Equatable, Sendable {
    struct Day: Equatable, Identifiable, Sendable {
        let date: String
        let dayOfWeek: String
        let code: Int?
        let high: Int?
        let low: Int?
        let precipitation: Int?

        var id: String { date }
        var weather: WeatherSky? { code.map(WeatherSky.init) }
        var description: String { weather?.description ?? "天気の情報がありません。" }
        var label: String { "\(Int(date.dropFirst(5).prefix(2)) ?? 0)/\(Int(date.suffix(2)) ?? 0)（\(dayOfWeek)）" }
    }

    struct Hour: Equatable, Identifiable, Sendable {
        let time: String
        let instant: Date
        let code: Int?
        let temperature: Int?
        let precipitation: Int?
        let humidity: Int?
        let windSpeed: Int?

        var id: String { time }
        var date: String { String(time.prefix(10)) }
        var weather: WeatherSky? { code.map(WeatherSky.init) }
    }

    let placeID: String
    let days: [Day]
    let hours: [Hour]

    func selectedDate(_ selected: String?, today: String) -> String? {
        if let selected, days.contains(where: { $0.date == selected }) { return selected }
        return days.first(where: { $0.date == today })?.date ?? days.first?.date
    }

    /// 今日だけは日をまたいで現在時刻以降の 24 件。その他は選択日の 0 時から。
    func hours(for date: String?, now: Date) -> [Hour] {
        guard let date else { return [] }
        let isToday = date == JST.day(now)
        return Array(hours.lazy.filter { isToday ? $0.instant >= now : $0.date == date }.prefix(24))
    }

    func from(today: String) -> Self? {
        let next = days.filter { $0.date >= today }
        guard !next.isEmpty else { return nil }
        if next.count == days.count { return self }
        return Self(placeID: placeID, days: next, hours: hours.filter { $0.date >= today })
    }
}
