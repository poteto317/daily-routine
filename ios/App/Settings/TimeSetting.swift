import Foundation

enum TimeSetting: String, CaseIterable, Identifiable {
    case duration = "defaultDurationMinutes"
    case notification = "defaultNotificationMinutes"
    case focus = "pomodoroFocusMinutes"
    case rest = "pomodoroBreakMinutes"
    case refresh = "backgroundRefreshIntervalMinutes"

    var id: String { rawValue }
    var label: String {
        switch self {
        case .duration: "所要時間"
        case .notification: "開始後の通知"
        case .focus: "ポモドーロの集中時間"
        case .rest: "ポモドーロの休憩時間"
        case .refresh: "表示の自動更新"
        }
    }
    var range: ClosedRange<Int> {
        switch self {
        case .duration: 1...1440
        case .notification: 0...120
        case .focus: 1...90
        case .rest: 1...30
        case .refresh: 0...60
        }
    }
    func parse(_ input: String) -> Int? {
        let trimmed = input.trimmingCharacters(in: .whitespacesAndNewlines)
        let digits = trimmed.applyingTransform(.fullwidthToHalfwidth, reverse: false) ?? trimmed
        guard digits.utf8.allSatisfy({ (48...57).contains($0) }),
              let value = Int(digits), range.contains(value) else { return nil }
        return value
    }

    static func apply(_ changes: [Self: String], original: J, to settings: inout J) throws {
        var draft = settings
        for (option, text) in changes {
            guard let value = option.parse(text) else { throw Payload.Invalid() }
            guard original[option.id] == settings[option.id] else { throw JSONFileError.changed }
            draft[option.id] = .int(value)
        }
        settings = draft
    }
}
