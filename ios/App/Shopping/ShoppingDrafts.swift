import Foundation

struct ShoppingItemDraft: Identifiable, Equatable {
    let original: J?
    let id: String
    var name: String
    var kind: ShoppingKind
    var note: String
    var interval: String
    var automatic: Bool
    var manualDue: String?
    private var recalculateDue = false

    init(_ original: J? = nil, kind: ShoppingKind = .once) {
        self.original = original
        id = original?.shoppingID ?? "shopping-" + UUID().uuidString
        name = original?.shoppingName ?? ""
        self.kind = original?["kind"].string.flatMap(ShoppingKind.init) ?? kind
        note = original?["note"].string ?? ""
        interval = String(original?["schedule"]["days"].int ?? 7)
        automatic = original?["schedule"]["automatic"].bool ?? true
    }

    private var days: Int? {
        guard let value = ShoppingInput.parseYen(interval)?.int, (1...ShoppingValidation.maximumDays).contains(value)
        else { return nil }
        return value
    }

    func due(today: String) -> String? {
        if let manualDue { return manualDue }
        guard let days else { return nil }
        if !recalculateDue, let schedule = original?["schedule"], days == schedule["days"].int {
            return schedule["due"].string
        }
        let base = original?["purchases"].items.first?["date"].string ?? today
        return try? ShoppingSchedule.adding(days, to: base)
    }

    mutating func recalculate() {
        manualDue = nil
        recalculateDue = true
    }

    func issue(today: String) -> ShoppingError? {
        if ShoppingInput.trim(name).isEmpty { return .name }
        if kind == .recurring {
            guard days != nil else { return .days }
            guard let date = due(today: today), JST.date(date) != nil else { return .date }
        }
        return nil
    }

    @discardableResult
    func save(in data: inout J, today: String) throws -> J {
        if let issue = issue(today: today) { throw issue }
        var schedule: J = .null
        if kind == .recurring, let days, let due = due(today: today) {
            schedule = original?["schedule"] ?? .null
            let deferred = schedule["deferred"] == true && schedule["days"].int == days && schedule["due"].string == due
            schedule["days"] = .int(days)
            schedule["due"] = .string(due)
            schedule["automatic"] = .bool(automatic)
            schedule["deferred"] = .bool(deferred)
        }
        var item: J = original ?? ["id": .string(id), "offers": [], "purchases": [],
                                    "updatedAt": .int(Int(Date().timeIntervalSince1970 * 1000))]
        item["name"] = .string(ShoppingInput.trim(name))
        item["note"] = .string(ShoppingInput.trim(note))
        item["done"] = .bool(item["done"] == true && item["kind"].string == kind.rawValue)
        item["kind"] = .string(kind.rawValue)
        item["schedule"] = schedule
        if let original {
            return try ShoppingItems.update(original, in: &data) { row, _ in row = item }
        }
        try ShoppingItems.insert(item, in: &data)
        return item
    }
}

struct ProductDraft: Identifiable, Equatable {
    let item: J
    let original: J?
    let id: String
    var product: String
    var store: String
    var amount: String
    var url: String
    var note: String

    init(_ item: J, offer: J? = nil) {
        self.item = item
        original = offer
        id = offer?.shoppingID ?? "offer-" + UUID().uuidString
        product = offer?["product"].string ?? ""
        store = offer?["store"].string ?? ""
        amount = offer?["amount"].int.map(String.init) ?? ""
        url = offer?["url"].string ?? ""
        note = offer?["note"].string ?? ""
    }

    var issue: ShoppingError? {
        if ShoppingInput.trim(product).isEmpty { return .product }
        if ShoppingInput.parseYen(amount) == nil { return .amount }
        if ShoppingValidation.productLink(url) == nil { return .link }
        return nil
    }

    @discardableResult
    func save(in data: inout J) throws -> J {
        if let issue { throw issue }
        guard let value = ShoppingInput.parseYen(amount), let link = ShoppingValidation.productLink(url)
        else { throw ShoppingError.invalid }
        return try ShoppingItems.update(item, in: &data) { row, _ in
            var offer: J = original ?? ["id": .string(id)]
            offer["product"] = .string(ShoppingInput.trim(product))
            offer["store"] = .string(ShoppingInput.trim(store))
            offer["amount"] = value
            offer["url"] = .string(link)
            offer["note"] = .string(ShoppingInput.trim(note))
            if let original {
                guard let index = row["offers"].items.firstIndex(of: original) else { throw ShoppingError.changed }
                row["offers"].items[index] = offer
            } else {
                row["offers"].items.append(offer)
            }
        }
    }
}
