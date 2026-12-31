import Foundation

extension J {
    var shoppingID: String { self["id"].string ?? "" }
    var shoppingName: String { self["name"].string ?? "" }
}

/// 確認した品目だけを変更する。編集中に別の品目が変わっても、最新の並びと内容を保つ。
enum ShoppingItems {
    static func read(_ data: J) throws -> [J] {
        guard ShoppingValidation.isShoppingList(data["shoppingItems"]) else { throw ShoppingError.invalid }
        return data["shoppingItems"].items
    }

    private static func index(of original: J, in items: [J]) throws -> Int {
        guard let index = items.firstIndex(where: { $0["id"] == original["id"] }), items[index] == original
        else { throw ShoppingError.changed }
        return index
    }

    @discardableResult
    static func update(_ original: J, in data: inout J, now: Date = Date(),
                       _ edit: (inout J, inout J) throws -> Void) throws -> J {
        var items = try read(data)
        let index = try index(of: original, in: items)
        var item = original
        var copy = data
        try edit(&item, &copy)
        guard item["id"] == original["id"] else { throw ShoppingError.changed }
        item["updatedAt"] = .int(Int(now.timeIntervalSince1970 * 1000))
        items[index] = item
        guard ShoppingValidation.isShoppingList(.array(items)) else { throw ShoppingError.invalid }
        copy["shoppingItems"] = .array(items)
        data = copy
        return item
    }
}

extension ShoppingItems {
    static func insert(_ item: J, in data: inout J) throws {
        let items = try read(data)
        guard !items.contains(where: { $0["id"] == item["id"] }) else { throw ShoppingError.changed }
        let list = J.array([item] + items)
        guard ShoppingValidation.isShoppingList(list) else { throw ShoppingError.invalid }
        data["shoppingItems"] = list
    }

    static func remove(_ original: J, in data: inout J) throws {
        var items = try read(data)
        let index = try index(of: original, in: items)
        items.remove(at: index)
        // 支出は品目の所有物ではない。レシートと単独支出のどちらも残す。
        data["shoppingItems"] = .array(items)
    }

    @discardableResult
    static func reopen(_ original: J, in data: inout J) throws -> J {
        try update(original, in: &data) { item, _ in
            guard item["done"] == true else { throw ShoppingError.changed }
            item["done"] = false
        }
    }

    @discardableResult
    static func snooze(_ original: J, today: String, in data: inout J) throws -> J {
        try update(original, in: &data) { item, _ in
            let schedule = item["schedule"]
            guard ShoppingSchedule.isSuggested(schedule, today: today) else { throw ShoppingError.changed }
            item["schedule"] = try ShoppingSchedule.snooze(schedule, today: today)
        }
    }

    @discardableResult
    static func removeOffer(_ offer: J, from original: J, in data: inout J) throws -> J {
        try update(original, in: &data) { item, _ in
            let index = try index(of: offer, in: item["offers"].items)
            item["offers"].items.remove(at: index)
        }
    }
}

enum ShoppingKind: String, CaseIterable {
    case once, recurring = "repeat", wish

    var title: String {
        switch self {
        case .once: "今回だけ"
        case .recurring: "繰り返し"
        case .wish: "いつか買う"
        }
    }
}

struct ShoppingList {
    struct History: Identifiable {
        let itemID: String
        let purchase: J
        var id: String { purchase.shoppingID }
    }

    private let items: [J]
    let once: [J]
    let wishes: [J]
    let recurring: [J]
    let suggested: [J]

    init(_ data: J, today: String) throws {
        let rows = try ShoppingItems.read(data)
        items = rows
        once = rows.filter { $0["kind"] == "once" && $0["done"] == false }
        wishes = rows.filter { $0["kind"] == "wish" && $0["done"] == false }
        recurring = rows.filter { $0["kind"] == "repeat" }.sorted {
            ($0["schedule"]["due"].string ?? "") < ($1["schedule"]["due"].string ?? "")
        }
        suggested = recurring.filter { ShoppingSchedule.isSuggested($0["schedule"], today: today) }
    }

    var history: [History] {
        items.flatMap { item in
            item["purchases"].items.map { History(itemID: item.shoppingID, purchase: $0) }
        }.sorted { ($0.purchase["date"].string ?? "") > ($1.purchase["date"].string ?? "") }
    }
}
