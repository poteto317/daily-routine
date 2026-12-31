import Foundation

/// Open-Meteo と保存済みの値は同じ方法で検査する。列の欠損は別の時刻に詰めず、不明のままにする。
extension Forecast {
    init(raw: J, placeID: String) throws {
        guard raw["error"].bool != true,
              raw.fields["timezone"].map({ $0.string == "Asia/Tokyo" }) ?? true,
              raw.fields["utc_offset_seconds"].map({ $0.int == 32_400 }) ?? true else { throw WeatherError.invalid }
        try Self.validateUnits(raw.fields["daily_units"], [
            "temperature_2m_max": "°C", "temperature_2m_min": "°C", "precipitation_probability_max": "%"
        ])
        try Self.validateUnits(raw.fields["hourly_units"], [
            "temperature_2m": "°C", "precipitation_probability": "%", "relative_humidity_2m": "%", "wind_speed_10m": "km/h"
        ])

        let daily = raw["daily"]
        var days: [Day] = []
        var midnights: [String: Date] = [:]
        var next: Date?
        for (i, key) in daily["time"].items.prefix(7).enumerated() {
            guard let date = key.string, let midnight = JST.date(date), next == nil || next == midnight else {
                throw WeatherError.invalid
            }
            let high = daily.measure("temperature_2m_max", i, -150...100)
            let low = daily.measure("temperature_2m_min", i, -150...100)
            let rain = daily.measure("precipitation_probability_max", i, 0...100)
            let code = daily.weatherCode(i)
            if let low, let high, low > high { throw WeatherError.invalid }
            guard high != nil || low != nil || rain != nil || code != nil else { throw WeatherError.invalid }
            let weekday = JST.calendar.component(.weekday, from: midnight)
            days.append(Day(date: date, dayOfWeek: ["日", "月", "火", "水", "木", "金", "土"][weekday - 1],
                            code: code, high: high, low: low, precipitation: rain))
            midnights[date] = midnight
            next = JST.calendar.date(byAdding: .day, value: 1, to: midnight)
        }
        guard !days.isEmpty else { throw WeatherError.invalid }

        let hourly = raw["hourly"]
        var hours: [Hour] = []
        var seen = Set<Date>()
        for (i, value) in hourly["time"].items.prefix(7 * 24).enumerated() {
            guard let input = value.string, let (time, instant) = Self.timestamp(input, midnights: midnights),
                  !seen.contains(instant) else { continue }
            let hour = Hour(time: time, instant: instant, code: hourly.weatherCode(i),
                            temperature: hourly.measure("temperature_2m", i, -150...100),
                            precipitation: hourly.measure("precipitation_probability", i, 0...100),
                            humidity: hourly.measure("relative_humidity_2m", i, 0...100),
                            windSpeed: hourly.measure("wind_speed_10m", i, 0...600))
            guard [hour.code, hour.temperature, hour.precipitation, hour.humidity, hour.windSpeed].contains(where: { $0 != nil })
            else { continue }
            seen.insert(instant)
            hours.append(hour)
        }
        self.init(placeID: placeID, days: days, hours: hours.sorted { $0.instant < $1.instant })
    }

    private static func validateUnits(_ units: J?, _ expected: [String: String]) throws {
        guard let units else { return }
        guard case .object = units else { throw WeatherError.invalid }
        for (key, unit) in expected {
            if let actual = units.fields[key], actual.string != unit { throw WeatherError.invalid }
        }
    }

    /// タイムゾーンのない応答はリクエストで指定した日本時間。端末の暦とタイムゾーンは使わない。
    private static func timestamp(_ value: String, midnights: [String: Date]) -> (String, Date)? {
        let day = String(value.prefix(10))
        let hour = String(value.dropFirst(11).prefix(2))
        guard let h = Int(hour), (0...23).contains(h), hour == String(format: "%02d", h) else { return nil }
        let local = "\(day)T\(hour):00"
        if value == local || value == local + ":00" {
            guard let midnight = midnights[day] else { return nil }
            return (local, midnight.addingTimeInterval(Double(h * 3600)))
        }
        guard value.hasPrefix(local), JST.date(day) != nil else { return nil }
        var iso = value
        if iso.count > 16, iso.dropFirst(16).first != ":" { iso.insert(contentsOf: ":00", at: iso.index(iso.startIndex, offsetBy: 16)) }
        let style = Date.ISO8601FormatStyle(includingFractionalSeconds: iso.contains("."))
        guard let time = try? style.parse(iso), time.timeIntervalSince1970.truncatingRemainder(dividingBy: 3600) == 0,
              midnights[JST.day(time)] != nil else { return nil }
        let jstHour = JST.calendar.component(.hour, from: time)
        return (JST.day(time) + String(format: "T%02d:00", jstHour), time)
    }

    /// 不要な外部フィールドや元の座標は保存しない。
    var cacheValue: J {
        func column(_ values: [Int?]) -> J { .array(values.map { $0.map(J.int) ?? .null }) }
        let daily: J = [
            "time": .array(days.map { .string($0.date) }), "weather_code": column(days.map(\.code)),
            "temperature_2m_max": column(days.map(\.high)), "temperature_2m_min": column(days.map(\.low)),
            "precipitation_probability_max": column(days.map(\.precipitation))
        ]
        let hourly: J = [
            "time": .array(hours.map { .string($0.time) }), "weather_code": column(hours.map(\.code)),
            "temperature_2m": column(hours.map(\.temperature)), "precipitation_probability": column(hours.map(\.precipitation)),
            "relative_humidity_2m": column(hours.map(\.humidity)), "wind_speed_10m": column(hours.map(\.windSpeed))
        ]
        return ["daily": daily, "hourly": hourly]
    }
}

private extension JSONValue {
    func measure(_ column: String, _ index: Int, _ allowed: ClosedRange<Double>) -> Int? {
        let values = self[column].items
        guard values.indices.contains(index), let value = values[index].double, allowed.contains(value) else { return nil }
        // JavaScript の Math.round は負の中点も正の方向へ丸める。
        let floorValue = floor(value)
        return Int(floorValue) + (value - floorValue < 0.5 ? 0 : 1)
    }

    func weatherCode(_ index: Int) -> Int? {
        let values = self["weather_code"].items
        guard values.indices.contains(index), let code = values[index].int, (0...99).contains(code) else { return nil }
        return code
    }
}
