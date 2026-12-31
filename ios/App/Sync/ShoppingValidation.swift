import Foundation

/// Web の shopping/validation に合わせる。購入 ID は品目をまたいで一意、候補 ID は品目内で一意。
enum ShoppingValidation {
    static let maximumDays = 3650

    /// 通常の閲覧では時計を戻しても過去の実績を開ける。受信・復元時は日本時間の今日を指定する。
    static func isShoppingList(_ items: J, today: String? = nil) -> Bool {
        guard case .array(let list) = items else { return false }
        var itemIDs = Set<String>()
        var purchaseIDs = Set<String>()
        for item in list {
            guard let id = text(item["id"]), itemIDs.insert(id).inserted,
                  text(item["name"]) != nil, item["note"].string != nil,
                  validSchedule(item, key: "schedule"),
                  BudgetValidation.safeYen(item["updatedAt"]) != nil,
                  validOffers(item["offers"]),
                  validPurchases(item["purchases"], ids: &purchaseIDs, today: today),
                  let done = item["done"].bool,
                  !done || (item["kind"].string != "repeat" && !item["purchases"].items.isEmpty)
            else { return false }
        }
        return true
    }

    /// 空欄は ""、無効な URL は nil。リンクを開く際にもこの戻り値だけを使用する。
    static func productLink(_ raw: String) -> String? {
        let value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if value.isEmpty { return "" }
        guard !raw.contains("\\"), !raw.unicodeScalars.contains(where: { $0.properties.generalCategory == .control }),
              value.range(of: #"^https?://[^/\\]"#, options: [.regularExpression, .caseInsensitive]) != nil,
              var parts = URLComponents(string: value), let host = parts.host, !host.isEmpty,
              parts.user == nil, parts.password == nil, (0...65535).contains(parts.port ?? 0),
              !host.contains(where: { $0.isWhitespace }) else { return nil }
        if parts.path.isEmpty { parts.path = "/" }
        return parts.url?.absoluteString
    }

    private static func text(_ value: J) -> String? {
        guard let text = value.string, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
        return text
    }

    private static func validSchedule(_ value: J, key: String) -> Bool {
        guard let schedule = value.fields[key] else { return false }
        switch value["kind"].string {
        case "once", "wish": return schedule == .null
        case "repeat":
            guard let due = schedule["due"].string else { return false }
            return (1...maximumDays).contains(schedule["days"].int ?? 0) && JST.date(due) != nil
                && schedule["automatic"].bool != nil && schedule["deferred"].bool != nil
        default: return false
        }
    }

    private static func validProduct(_ product: J, ids: inout Set<String>) -> Bool {
        guard let id = text(product["id"]), ids.insert(id).inserted,
              product["product"].string != nil, product["store"].string != nil,
              let amount = product.fields["amount"] else { return false }
        return amount == .null || BudgetValidation.safeYen(amount) != nil
    }

    private static func validOffers(_ value: J) -> Bool {
        guard case .array(let offers) = value else { return false }
        var ids = Set<String>()
        return offers.allSatisfy { offer in
            guard validProduct(offer, ids: &ids), text(offer["product"]) != nil, offer["note"].string != nil,
                  let url = offer["url"].string else { return false }
            return productLink(url) != nil
        }
    }

    private static func validPurchases(_ value: J, ids: inout Set<String>, today: String?) -> Bool {
        guard case .array(let purchases) = value else { return false }
        var limit = today
        for purchase in purchases {
            guard validProduct(purchase, ids: &ids), text(purchase["name"]) != nil,
                  let date = purchase["date"].string, JST.date(date) != nil,
                  limit.map({ date <= $0 }) ?? true,
                  validSchedule(purchase, key: "before"), validSchedule(purchase, key: "after")
            else { return false }
            if let budget = purchase.fields["budget"], budget != "pending", budget != "posted" { return false }
            limit = date
        }
        return true
    }
}
