import Foundation

enum WeatherAge: String {
    case fresh, stale, expired

    /// Web の getWeatherAge と同じミリ秒単位。境界を含めて 30 分、12 時間まで使える。
    init(timestamp: Double, now: Double) {
        let elapsed = now - timestamp
        guard elapsed.isFinite, (0...43_200_000).contains(elapsed) else {
            self = .expired
            return
        }
        self = elapsed <= 1_800_000 ? .fresh : .stale
    }
}

struct WeatherCache {
    static let forecastKey = "weatherForecast"
    static let namesKey = "weatherNames"

    let forecast: Forecast
    let updated: Date
    let age: WeatherAge

    static func read(_ local: J, for choice: WeatherSelection, now: Date) -> Self? {
        let raw = local[forecastKey]
        guard choice.accepted, (try? WeatherSelection(local)) == choice, raw["point"].string == choice.place.id,
              let timestamp = raw["updated"].double else { return nil }
        let age = WeatherAge(timestamp: timestamp, now: now.timeIntervalSince1970 * 1000)
        let today = JST.day(now)
        guard age != .expired, let forecast = try? Forecast(raw: raw, placeID: choice.place.id).from(today: today),
              forecast.days.first?.date == today else { return nil }
        return Self(forecast: forecast, updated: Date(timeIntervalSince1970: timestamp / 1000), age: age)
    }

    static func store(_ forecast: Forecast, for choice: WeatherSelection, at date: Date, in local: inout J) throws {
        guard choice.accepted, try WeatherSelection(local) == choice, forecast.placeID == choice.place.id
        else { throw ProfileError.conflict }
        var value = forecast.cacheValue
        value["point"] = .string(choice.place.id)
        value["updated"] = .double(date.timeIntervalSince1970 * 1000)
        local[forecastKey] = value
    }

    static func name(_ local: J, point: WeatherPoint, now: Date) -> String? {
        freshNames(local, now: now).last(where: { $0["point"].string == point.id })?["name"].string
    }

    private static func freshNames(_ local: J, now: Date) -> [J] {
        local[namesKey].items.suffix(10).filter { entry in
            guard let timestamp = entry["updated"].double, let key = entry["point"].string,
                  WeatherPoint(id: key) != nil, WeatherPlace.clean(entry["name"].string) != nil else { return false }
            return (0...2_592_000).contains(now.timeIntervalSince1970 - timestamp)
        }
    }

    static func storeName(_ name: String, for choice: WeatherSelection, at date: Date, in local: inout J) throws {
        guard choice.accepted, try WeatherSelection(local) == choice, choice.place.name == nil,
              let name = WeatherPlace.clean(name) else { throw ProfileError.conflict }
        let id = choice.place.id
        let others = freshNames(local, now: date).filter { $0["point"].string != id }.suffix(9)
        let entry: J = ["point": .string(id), "name": .string(name), "updated": .double(date.timeIntervalSince1970)]
        local[namesKey] = .array(Array(others) + [entry])
    }
}
