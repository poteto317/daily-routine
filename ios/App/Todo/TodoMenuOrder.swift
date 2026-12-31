import Foundation

/// headerMenuOrder.ts の固定項目を除いた自然順。管理画面とアプリのメニューで共用する。
enum TodoMenuOrder {
    static let before = [
        "journal", "weekly-log", "weight-tracker", "workout-tracker", "pomodoro", "worktracker", "meal",
        "budget", "shopping-list", "weather", "calendar", "statistics", "preset",
    ]
    static let after = ["todo-list-management", "sync-management", "bug-report", "test-matrix"]

    static func route(_ id: String) -> String { "todo-list-" + id }

    static func full(saved: [String], listIDs: [String]) -> [String] {
        let natural = before + listIDs.map(route) + after
        var seen = Set(natural)
        let extras = saved.filter { $0 != "todo-lists" && seen.insert($0).inserted }
        let candidates = natural + extras
        var first: [String: Int] = [:]
        var lastList: Int?
        func dynamic(_ key: String) -> Bool {
            key.hasPrefix("todo-list-") && key != "todo-list-management"
        }
        for (index, key) in saved.enumerated() {
            if first[key] == nil { first[key] = index }
            if dynamic(key) { lastList = index }
        }
        let anchor = first["todo-lists"] ?? lastList
        // 未登録のリストは旧「todo-lists」の位置、なければ最後のリストの次に自然順で並べる。
        func rank(_ key: String) -> (Int, Int) {
            if let index = first[key] { return (index, 0) }
            if let anchor, dynamic(key) { return (anchor, 1) }
            return (saved.count, 0)
        }
        return candidates.sorted { rank($0) < rank($1) }
    }
}
