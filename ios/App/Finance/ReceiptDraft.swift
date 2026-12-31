import Foundation

struct ReceiptDraft: Equatable {
    var date: String
    var amount: String
    let categoryID: String

    static func validDate(_ value: String) -> Bool {
        value >= "1000-01-01" && JST.date(value) != nil
    }

    /// 対象外の写真は nil。必須キーの欠損は通信エラー、有効な値のない欄は手入力に戻す。
    static func decode(_ response: J, sent: [J]) throws -> Self? {
        if response == .null { return nil }
        guard let rawDate = response.fields["date"], let amount = response.fields["amount"],
              let rawIndex = response.fields["categoryIndex"] else { throw BudgetError.receipt }
        let date = rawDate.string ?? ""
        let yen = BudgetValidation.safeYen(amount) ?? 0
        var id = ""
        if let index = rawIndex.int, index > 0, index <= sent.count {
            id = sent[index - 1]["id"].string ?? ""
        }
        return Self(date: validDate(date) ? date : "", amount: yen > 0 ? String(yen) : "", categoryID: id)
    }
}
