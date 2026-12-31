import Foundation

/// Firebase の syncRoutines は callable ではない。登録と停止で同じ HTTP 契約を使う。
enum Subscription {
    enum Route: String {
        case local, subscribing, server, stopping

        init(local: J) {
            guard let value = local.fields["notificationRoute"] else { self = .local; return }
            // 読めない値で端末予約を再開すると二重配信になる。
            self = Self(rawValue: value.string ?? "") ?? .stopping
        }

        var uncertain: Bool { self == .subscribing || self == .stopping }
    }

    enum Reply { case confirmed, mismatch, uncertain }

    static func body(token: String, rules: [NotificationSchedule.Rule]) throws -> J {
        guard (1...1024).contains(token.utf8.count), token.utf8.allSatisfy({
            (48...57).contains($0) || (65...90).contains($0) || (97...122).contains($0) || "_.:+-".utf8.contains($0)
        }) else { throw RoutineIssue("通知用トークンを取得し直してください。") }
        guard rules.count <= 100 else { throw RoutineIssue("サーバーに登録できる通知は曜日別に100件までです。") }
        var ids = Set<String>()
        let routines: [J] = try rules.map { rule in
            guard (1...100).contains(rule.id.utf16.count), !rule.id.contains("/"), ids.insert(rule.id).inserted,
                  (0...7).contains(rule.day), (0..<1440).contains(rule.start),
                  (1...Int(Int32.max)).contains(rule.delay) else {
                throw RoutineIssue("予定の識別子、曜日または時刻を確認してください。")
            }
            return ["id": .string(rule.id), "title": "登録した予定", "startTime": .string(Schedule.clock(rule.start)),
                    "daysOfWeek": [.int(rule.day)], "notificationMinutes": .int(rule.delay)]
        }
        return ["token": .string(token), "routines": .array(routines)]
    }

    /// 所有者違いを明示する応答だけは、新しいトークンで一度だけ再試行する。
    @MainActor
    static func submit(token: String, verify: @MainActor () throws -> Void, renew: () async throws -> String,
                       post: (String) async throws -> Reply) async throws -> Bool {
        try verify()
        let first = try await post(token)
        try verify()
        guard first == .mismatch else { return first == .confirmed }
        let replacement = try await renew()
        try verify()
        guard !replacement.isEmpty, replacement != token else { return false }
        let result = try await post(replacement)
        try verify()
        return result == .confirmed
    }
}
