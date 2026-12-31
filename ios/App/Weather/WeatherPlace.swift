import Foundation

/// 0.01 度単位。端末から得た元の座標を画面、保存先、通信に渡さない。
struct WeatherPoint: Equatable, Sendable {
    private let lat: Int
    private let lon: Int
    var latitude: Double { Double(lat) / 100 }
    var longitude: Double { Double(lon) / 100 }
    var latitudeText: String { Self.text(lat) }
    var longitudeText: String { Self.text(lon) }
    var id: String { "\(latitudeText),\(longitudeText)" }
    var label: String { "\(latitudeText), \(longitudeText)" }

    init(latitude: Double, longitude: Double) throws {
        guard (-90...90).contains(latitude), (-180...180).contains(longitude) else { throw WeatherError.position }
        lat = Self.rounded(latitude)
        lon = Self.rounded(longitude)
    }

    init?(id: String) {
        let parts = id.split(separator: ",")
        guard parts.count == 2, let lat = Double(parts[0]), let lon = Double(parts[1]),
              let point = try? Self(latitude: lat, longitude: lon), point.id == id else { return nil }
        self = point
    }

    private static func text(_ value: Int) -> String {
        let n = abs(value)
        return (value < 0 ? "-" : "") + "\(n / 100)." + String(format: "%02d", n % 100)
    }

    /// Web の toFixed(2) と同じく、元の浮動小数点値を直接、中点から遠い側へ丸める。
    /// 先に 100 倍すると 1.005 のような値が中点ちょうどに丸められるため、積和で比較する。
    private static func rounded(_ value: Double) -> Int {
        let base = floor(abs(value) * 100)
        let difference = (-base - 0.5).addingProduct(abs(value), 100)
        let units = Int(base) + (difference < 0 ? 0 : 1)
        return value < 0 ? -units : units
    }
}

struct WeatherPlace: Identifiable, Equatable, Sendable {
    static let tokyo = WeatherPlace(point: try! WeatherPoint(latitude: 35.6762, longitude: 139.6503), name: "東京")

    let point: WeatherPoint
    let name: String?
    var id: String { point.id }

    init(point: WeatherPoint, name: String? = nil) {
        self.point = point
        self.name = name
    }

    static func clean(_ value: String?) -> String? {
        guard let text = value?.trimmingCharacters(in: .whitespacesAndNewlines),
              (1...180).contains(text.utf16.count), text.rangeOfCharacter(from: .controlCharacters) == nil else {
            return nil
        }
        return text
    }

    static func candidates(_ raw: J) throws -> [WeatherPlace] {
        guard case .object = raw, raw["error"].bool != true else { throw WeatherError.invalid }
        guard let results = raw.fields["results"] else { return [] }
        guard case .array(let rows) = results else { throw WeatherError.invalid }
        var seen = Set<String>()
        return rows.prefix(10).compactMap { row in
            guard let city = clean(row["name"].string), let lat = row["latitude"].double,
                  let lon = row["longitude"].double, let point = try? WeatherPoint(latitude: lat, longitude: lon),
                  seen.insert(point.id).inserted else { return nil }
            var components = [city]
            for key in ["admin1", "country"] {
                if let part = clean(row[key].string), !components.contains(part) { components.append(part) }
            }
            return Self(point: point, name: clean(components.joined(separator: " ・ ")) ?? city)
        }
    }
}

/// 明示的に選択された地点だけが通信を許可する。同じ座標を再選択しても旧応答は使わない。
struct WeatherSelection: Equatable {
    static let key = "weatherLocation"
    let place: WeatherPlace
    let preload: Bool
    let revision: UUID?
    var accepted: Bool { revision != nil }

    init(_ local: J) throws {
        guard let saved = local.fields[Self.key] else {
            place = .tokyo
            preload = false
            revision = nil
            return
        }
        guard let id = saved["point"].string, let point = WeatherPoint(id: id),
              let revision = saved["revision"].string.flatMap(UUID.init(uuidString:)),
              let preload = saved["preload"].bool else { throw WeatherError.corrupt }
        let name = WeatherPlace.clean(saved["name"].string)
        guard saved.fields["name"] == .null || name != nil else { throw WeatherError.corrupt }
        self.revision = revision
        self.preload = preload
        place = WeatherPlace(point: point, name: name)
    }

    func select(_ next: WeatherPlace, preload: Bool, in local: inout J) throws {
        guard try Self(local) == self else { throw ProfileError.conflict }
        guard next.name == WeatherPlace.clean(next.name) else { throw WeatherError.invalid }
        local[Self.key] = [
            "point": .string(next.id), "name": next.name.map(J.string) ?? .null,
            "preload": .bool(preload), "revision": .string(UUID().uuidString)
        ]
        if !accepted || next.point != place.point { local.fields.removeValue(forKey: WeatherCache.forecastKey) }
    }

    func reset(in local: inout J) throws {
        guard accepted, try Self(local) == self else { throw ProfileError.conflict }
        local.fields.removeValue(forKey: Self.key)
        local.fields.removeValue(forKey: WeatherCache.forecastKey)
        local.fields.removeValue(forKey: WeatherCache.namesKey)
    }
}
