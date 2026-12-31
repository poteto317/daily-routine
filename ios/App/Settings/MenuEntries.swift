import Foundation

struct MenuEntry: Identifiable, Equatable {
    let id: String
    let label: String
    let systemImage: String
    let feature: String?
    let fixed: Bool

    init(_ id: String, _ label: String, _ image: String, _ feature: String? = nil, fixed: Bool = false) {
        self.id = id
        self.label = label
        systemImage = image
        self.feature = feature
        self.fixed = fixed
    }

    static let home = MenuEntry("home", "ルーティン", "house", fixed: true)
    static let settings = MenuEntry("settings", "設定", "gearshape", fixed: true)
    static let account = MenuEntry("account-admin", "アカウント管理", "person.badge.shield.checkmark", "accountAdmin", fixed: true)
    static let items = [
        MenuEntry("journal", "ジャーナル", "book", "journal"),
        MenuEntry("weekly-log", "業務日誌", "calendar.badge.clock", "weeklyLog"),
        MenuEntry("weight-tracker", "体重記録", "scalemass", "weightTracker"),
        MenuEntry("workout-tracker", "運動記録", "figure.run", "workoutTracker"),
        MenuEntry("pomodoro", "ポモドーロ", "timer", "pomodoro"),
        MenuEntry("worktracker", "作業記録", "stopwatch", "worktracker"),
        MenuEntry("meal", "食事記録", "fork.knife", "meal"),
        MenuEntry("budget", "家計簿", "wallet.pass", "budget"),
        MenuEntry("shopping-list", "買い物リスト", "cart", "shoppingList"),
        MenuEntry("weather", "天気予報", "cloud.sun", "weather"),
        MenuEntry("calendar", "達成カレンダー", "calendar", "calendar"),
        MenuEntry("statistics", "統計・レポート", "chart.bar", "statistics"),
        MenuEntry("preset", "プリセット管理", "square.stack", "preset"),
        MenuEntry("todo-list-management", "Todoリスト管理", "list.bullet.rectangle"),
        MenuEntry("sync-management", "同期履歴管理", "icloud", "syncManagement"),
        MenuEntry("bug-report", "報告・問い合わせ", "envelope"),
        MenuEntry("test-matrix", "テストマトリクス", "checklist", "testMatrix")
    ]

    /// 非表示・管理者限定・未知の ID は元の位置に残し、表示中の枠だけを入れ替える。
    static func reorder(_ data: inout J, isAdmin: Bool, expected: [String], next: [String]) throws {
        let current = menuEntries(data: data, isAdmin: isAdmin).filter { !$0.fixed }.map(\.id)
        let movable = Set(current)
        guard current == expected, current.count == next.count, movable == Set(next) else {
            throw JSONFileError.changed
        }
        let full = try TodoLists(data).fullMenuOrder
        var order = next.makeIterator()
        let result = full.map { J.string(movable.contains($0) ? order.next() ?? $0 : $0) }
        data["settings"]["menuOrder"] = .array(result)
    }
}

@MainActor
func menuEntries(for store: DailyStore, includeHidden: Bool = false) -> [MenuEntry] {
    menuEntries(data: store.data, isAdmin: store.isAdmin && !store.isAnonymous, includeHidden: includeHidden)
}

func menuEntries(data: J, isAdmin: Bool, includeHidden: Bool = false) -> [MenuEntry] {
    let settings = data["settings"]
    func shown(_ item: MenuEntry) -> Bool {
        guard let key = item.feature else { return true }
        return includeHidden || settings["visibleFeatures"][key] != false
    }
    let todo = try? TodoLists(data)
    var entries = Dictionary(uniqueKeysWithValues: MenuEntry.items.map { ($0.id, $0) })
    if !isAdmin { entries["test-matrix"] = nil }
    for list in todo?.lists ?? [] where includeHidden || list["isHidden"] != true {
        let id = TodoMenuOrder.route(list.todoID)
        entries[id] = MenuEntry(id, list["title"].string ?? "", "checkmark.square", "todoLists")
    }
    let order = todo?.fullMenuOrder ?? TodoMenuOrder.full(
        saved: settings["menuOrder"].items.compactMap(\.string), listIDs: []
    )
    var result: [MenuEntry] = [.home]
    result += order.compactMap { entries[$0] }.filter(shown)
    result.append(.settings)
    if isAdmin && shown(.account) { result.append(.account) }
    return result
}
