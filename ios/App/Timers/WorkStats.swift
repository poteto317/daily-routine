import Foundation

enum WorkMood: String, CaseIterable {
    case great, good, normal, tired, stressed

    var label: String {
        switch self {
        case .great: "絶好調"
        case .good: "良い"
        case .normal: "普通"
        case .tired: "疲れた"
        case .stressed: "ストレス"
        }
    }

    var emoji: String {
        switch self {
        case .great: "😄"
        case .good: "😊"
        case .normal: "😐"
        case .tired: "😮‍💨"
        case .stressed: "😰"
        }
    }
}

/// Web の calculateTemplateStats と同じく、同一テンプレートの履歴を新しい順で受ける。
struct WorkStats {
    enum Trend: String { case first, improving, declining, stable }

    let count: Int
    let averageDuration: Double
    let bestDuration: Double
    let trend: Trend
    let recent: [J]
    private let previousDuration: [String: Double]

    init(_ rows: [J]) {
        count = rows.count
        recent = Array(rows.prefix(3))
        let durations = rows.map(Self.duration)
        let valid = rows.filter { Self.duration($0) > 0 }
        bestDuration = valid.lazy.map(Self.duration).min() ?? 0
        averageDuration = valid.isEmpty ? 0 : Self.totalTime(valid) / Double(valid.count)
        if valid.count < 2 {
            trend = .first
        } else {
            let recent = valid.prefix(3)
            let average = Self.totalTime(Array(recent)) / Double(recent.count)
            if average < bestDuration * 1.1 { trend = .improving }
            else if average > averageDuration * 1.1 { trend = .declining }
            else { trend = .stable }
        }
        // sessionHistoryMeta は直前の0秒・未完了を比較時だけ無限大として扱う。
        var previous: [String: Double] = [:]
        for (row, value) in zip(rows, durations.dropFirst()) {
            guard let id = row["id"].string, previous[id] == nil else { continue }
            previous[id] = value == 0 ? .infinity : value
        }
        previousDuration = previous
    }

    private static func duration(_ row: J) -> Double { row["duration"].double ?? 0 }

    static func totalTime(_ rows: [J]) -> Double {
        rows.reduce(0) { $0 + duration($1) }
    }

    func isImprovement(_ row: J) -> Bool {
        guard let id = row["id"].string, let prior = previousDuration[id] else { return false }
        return Self.duration(row) < prior
    }

    func isNewRecord(_ row: J) -> Bool {
        count > 1 && Self.duration(row) == bestDuration
    }

    func hint(elapsedTime: Double) -> String? {
        if trend == .improving { return "改善傾向！ベスト記録に近づいています" }
        if trend == .declining && elapsedTime > averageDuration { return "平均より時間がかかっています" }
        if elapsedTime < bestDuration { return "新記録達成！" }
        return nil
    }

    /// 同じ時刻の候補には元の配列順を使う。検索文字列の空白も Web と同じく検索の一部。
    static func suggestions(_ templates: [J], query: String) -> [J] {
        let needle = query.lowercased()
        let matches = templates.compactMap { template -> (row: J, time: TimeInterval)? in
            guard let name = template["name"].string,
                  needle.isEmpty || name.lowercased().range(of: needle, options: .literal) != nil else { return nil }
            let used = template["lastUsedAt"].string ?? ""
            let style = Date.ISO8601FormatStyle(includingFractionalSeconds: used.contains("."))
            let time = used.isEmpty ? 0 : (try? style.parse(used))?.timeIntervalSince1970
            return (template, time ?? 0)
        }
        return matches.sorted { $0.time > $1.time }.prefix(5).map(\.row)
    }
}
