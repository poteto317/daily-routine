import Foundation

/// Web の checkout/snapshot と同じく全月を通して支出と購入の二重登録を検出する。
enum BudgetValidation {
    static let maximum = 9_007_199_254_740_991

    /// 商品・購入・レシートとの配賦は 0 以上の安全な整数円に限る。
    static func safeYen(_ value: J) -> Int? {
        guard let amount = value.int, (0...maximum).contains(amount) else { return nil }
        return amount
    }

    /// 通常の家計簿には旧 Web 版の小数も含まれる。取り込み時に丸めない。
    static func isAmount(_ value: J, positive: Bool = false) -> Bool {
        guard let amount = value.double, (0...Double(maximum)).contains(amount) else { return false }
        return !positive || amount > 0
    }

    @discardableResult
    static func validateLedger(_ budgetData: J) throws -> Set<String> {
        guard case .object(let months) = budgetData["expenses"] else { throw Payload.Invalid() }
        var expenses = Set<String>()
        var purchases = Set<String>()
        for (month, rows) in months {
            guard case .array(let entries) = rows else { throw Payload.Invalid() }
            for row in entries {
                guard unique(row["id"], in: &expenses),
                      let date = row["date"].string, JST.date(date) != nil, date.prefix(7) == month,
                      isAmount(row["amount"]), row["createdAt"].string != nil,
                      row.fields["usedTime"] == nil || row["usedTime"].string != nil,
                      row.fields["categoryId"] == nil || row["categoryId"].string != nil else { throw Payload.Invalid() }
                try validateLinks(row, ids: &purchases)
            }
        }
        return purchases
    }

    private static func validateLinks(_ row: J, ids: inout Set<String>) throws {
        let origin = row["origin"].string
        if row.fields["origin"] != nil, !["manual", "receipt", "shopping"].contains(origin ?? "") {
            throw Payload.Invalid()
        }
        guard let value = row.fields["purchaseLinks"] else {
            guard origin != "shopping" else { throw Payload.Invalid() }
            return
        }
        guard case .array(let links) = value, origin != "manual", origin != "shopping" || links.count == 1
        else { throw Payload.Invalid() }
        for link in links {
            guard unique(link["purchaseId"], in: &ids),
                  let date = link["date"].string, JST.date(date) != nil,
                  let amount = safeYen(link["amount"]), amount > 0 else { throw Payload.Invalid() }
        }
    }

    private static func unique(_ value: J, in ids: inout Set<String>) -> Bool {
        guard let id = value.string, !id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return false }
        return ids.insert(id).inserted
    }
}
