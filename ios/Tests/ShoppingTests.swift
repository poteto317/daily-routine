import SwiftUI
import XCTest
@testable import DailyRoutine

final class ShoppingTests: XCTestCase {
    private let today = "2026-12-29"
    private let cycle: J = ["days": 14, "due": "2026-12-31", "automatic": true, "deferred": false, "extra": "web"]

    func testSuggestionLeadIsCappedAndSnoozeSuppressesItAcrossNewYear() throws {
        for (days, date, expected) in [(1, "2026-12-30", false), (1, "2026-12-31", true),
                                       (7, "2026-12-29", false), (7, "2026-12-30", true),
                                       (14, "2026-12-28", false), (14, "2026-12-29", true),
                                       (28, "2026-12-27", false), (28, "2026-12-28", true),
                                       (28, "2027-01-04", true)] {
            var schedule = cycle
            schedule["days"] = .int(days)
            XCTAssertEqual(ShoppingSchedule.isSuggested(schedule, today: date), expected, "\(days)日間隔で\(date)")
        }
        let next = try ShoppingSchedule.snooze(cycle, today: today)
        XCTAssertEqual(next, ["days": 17, "due": "2027-01-03", "automatic": true, "deferred": true, "extra": "web"])
        XCTAssertFalse(ShoppingSchedule.isSuggested(next, today: "2027-01-02"))
        XCTAssertTrue(ShoppingSchedule.isSuggested(next, today: "2027-01-03"))
    }

    func testSnoozeAfterDueUsesTodayAndFixedIntervalsDoNotGrow() throws {
        var fixed = cycle
        fixed["automatic"] = false
        let next = try ShoppingSchedule.snooze(fixed, today: "2027-01-05")
        XCTAssertEqual(next["due"], "2027-01-08")
        XCTAssertEqual(next["days"], 14)
        var longest = cycle
        longest["days"] = 3650
        XCTAssertEqual(try ShoppingSchedule.snooze(longest, today: today)["days"], 3650)
        XCTAssertThrowsError(try ShoppingSchedule.snooze(cycle, today: "9999-12-31"))
    }

    func testAutomaticIntervalsAdjustHalfOfDifferenceUpToOneQuarter() throws {
        var deferred = cycle
        deferred["deferred"] = true
        for (date, days, due) in [("2026-12-02", 10, "2026-12-12"), ("2026-12-11", 12, "2026-12-23"),
                                  ("2026-12-14", 13, "2026-12-27"), ("2026-12-16", 15, "2026-12-31"),
                                  ("2026-12-19", 16, "2027-01-04"), ("2027-02-01", 18, "2027-02-19"),
                                  ("2026-12-01", 14, "2026-12-15")] {
            let next = try ShoppingSchedule.afterPurchase(deferred, date: date, previousDate: "2026-12-01")
            XCTAssertEqual(next["days"].int, days, date)
            XCTAssertEqual(next["due"].string, due)
            XCTAssertEqual(next["deferred"], false)
            XCTAssertEqual(next["extra"], "web")
        }
        XCTAssertEqual(try ShoppingSchedule.afterPurchase(cycle, date: "2028-02-15")["due"], "2028-02-29")
        var fixed = cycle
        fixed["automatic"] = false
        let leap = try ShoppingSchedule.afterPurchase(fixed, date: "2028-02-21", previousDate: "2028-02-13")
        XCTAssertEqual(leap["days"], 14)
        XCTAssertEqual(leap["due"], "2028-03-06")
    }

    func testYenPreservesMissingAndZeroRejectsFractionsAndUnsafeValues() {
        XCTAssertEqual(ShoppingInput.parseYen("　 "), .null)
        XCTAssertEqual(ShoppingInput.parseYen("０"), 0)
        XCTAssertEqual(ShoppingInput.parseYen("　００３９８ "), 398)
        XCTAssertEqual(ShoppingInput.parseYen("9007199254740991"), 9_007_199_254_740_991)
        for invalid in ["1e4", "-1", "1.5", "100円", "9,000", "1 2", "9007199254740992", "9223372036854775808"] {
            XCTAssertNil(ShoppingInput.parseYen(invalid), invalid)
        }
    }

    func testPriceSummaryOmitsMissingPricesIncludesZeroAndRoundsLargeTotalsExactly() {
        XCTAssertEqual(Purchases.priceSummary([["amount": .null]]), .null)
        XCTAssertEqual(Purchases.priceSummary([["amount": .null], ["amount": 0], ["amount": 271]]),
                       ["latest": 0, "min": 0, "average": 136])
        let large: J = ["amount": 9_007_199_254_740_991]
        let prices = [large, large, ["amount": 9_007_199_254_740_989]]
        XCTAssertEqual(Purchases.priceSummary(prices),
                       ["latest": 9_007_199_254_740_991, "min": 9_007_199_254_740_989, "average": 9_007_199_254_740_990])
        XCTAssertEqual(Purchases.priceSummary(Array(repeating: large, count: 1200))["average"], 9_007_199_254_740_991)
    }
}

extension ShoppingTests {
    private func item(_ id: String = "milk", name: String = "牛乳", kind: String = "once") -> J {
        ["id": .string(id), "name": .string(name), "kind": .string(kind), "note": "", "updatedAt": 9,
         "done": false, "offers": [], "purchases": [], "schedule": kind == "repeat" ? cycle : .null, "newKey": 5]
    }

    private func payload(_ items: [J]) -> J {
        var data = Payload.empty
        data["shoppingItems"] = .array(items)
        data["budgetCategories"] = [["id": "food", "name": "食費", "createdAt": "2026-10-15T00:00:00Z"]]
        data["budgetData"]["future"] = ["keep": true]
        data["todoLists"] = [["id": "keep", "name": "別の予定"]]
        return data
    }

    private func expenses(_ data: J) -> [J] { data["budgetData"]["expenses"]["2026-12"].items }

    private func review(_ data: J, _ ids: [String] = [], category: String = "", date: String? = nil) throws -> Checkout.Review {
        .init(day: try Checkout.day(data, date: date ?? today), ids: ids, categoryID: category)
    }

    private func record(_ id: String, _ yen: Int?, date: String? = nil) -> Purchases.Change {
        .record(id: id, date: date ?? today, product: " 低脂肪 ", store: " 駅前店 ", amount: yen)
    }

    func testBlankToZeroToPaidAndBackOnlyPostsOnOriginalDay() throws {
        let once = item()
        var data = payload([once])
        let bought = try Purchases.apply(record("first", nil, date: "2026-12-24"), to: once, in: &data, today: today)
        XCTAssertEqual(bought["done"], true)
        let entry = try XCTUnwrap(bought["purchases"].items.first)
        XCTAssertEqual(entry["date"], "2026-12-24")
        XCTAssertEqual(entry["budget"], "pending")
        XCTAssertEqual(entry.fields["amount"], .null)
        XCTAssertEqual(entry["product"], "低脂肪")
        XCTAssertEqual(entry["store"], "駅前店")
        XCTAssertEqual(entry["before"], .null)
        XCTAssertEqual(entry["after"], .null)
        XCTAssertTrue(expenses(data).isEmpty)
        let zero = try Purchases.apply(.correct(id: "first", store: "西口", amount: 0), to: bought, in: &data, today: today)
        XCTAssertEqual(zero["purchases"].items.first?["amount"], 0)
        XCTAssertTrue(expenses(data).isEmpty)
        let edit = Purchases.Change.correct(id: "first", store: "西口", amount: 230)
        let snapshot = data
        XCTAssertThrowsError(try Purchases.apply(edit, to: zero, in: &data, today: today))
        XCTAssertEqual(data, snapshot)
        let choice = try review(data, category: "food", date: "2026-12-24")
        let paid = try Purchases.apply(edit, to: zero, review: choice, in: &data, today: today)
        XCTAssertEqual(paid["purchases"].items.first?["budget"], "posted")
        XCTAssertEqual(expenses(data).count, 1)
        let single = try XCTUnwrap(expenses(data).first)
        XCTAssertEqual(single["categoryId"], "food")
        XCTAssertEqual(single["date"], "2026-12-24")
        XCTAssertEqual(single["amount"], 230)
        let adjust = try review(data, date: "2026-12-24")
        let corrected = try Purchases.apply(.correct(id: "first", store: "西口", amount: 210), to: paid,
                                             review: adjust, in: &data, today: today)
        XCTAssertEqual(expenses(data).first?["id"], single["id"])
        XCTAssertEqual(expenses(data).first?["amount"], 210)
        let remove = try review(data, date: "2026-12-24")
        let pending = try Purchases.apply(.correct(id: "first", store: "西口", amount: nil), to: corrected,
                                           review: remove, in: &data, today: today)
        XCTAssertEqual(pending["purchases"].items.first?["budget"], "pending")
        XCTAssertTrue(expenses(data).isEmpty)
        XCTAssertEqual(data["budgetData"]["future"], ["keep": true])
    }

    func testReceiptAfterTwoPurchasesCountsOnly800AllowsPartialAndKeepsTotalOnUndo() throws {
        let milk = item(), bread = item("bread", name: "パン"), rice = item("rice", name: "お米")
        var data = payload([milk, bread, rice])
        let first = try review(data)
        let bought = try Purchases.apply(record("m", 200), to: milk, review: first, in: &data, today: today)
        let second = try review(data)
        try Purchases.apply(record("b", 300), to: bread, review: second, in: &data, today: today)
        let ids = expenses(data).compactMap { $0["id"].string }
        XCTAssertEqual(ids.count, 2)
        let receiptReview = try review(data, ids, category: "food")
        let mergedExpense = try Checkout.applyReceipt(receiptReview, amount: 800, to: &data)
        XCTAssertEqual(expenses(data).count, 1)
        XCTAssertEqual(mergedExpense["amount"], 800)
        XCTAssertEqual(Checkout.remainingYen(mergedExpense), 300)
        var choice = Checkout.Selection(.purchase, data: data, date: today, amount: 300)
        XCTAssertNil(choice.review)
        choice.select(mergedExpense["id"].string)
        let riceItem = try Purchases.apply(record("r", 300), to: rice, review: choice.review, in: &data, today: today)
        XCTAssertEqual(Checkout.remainingYen(try XCTUnwrap(expenses(data).first)), 0)
        XCTAssertTrue(Checkout.Selection(.purchase, data: data, date: today, amount: 1).candidates.isEmpty)
        let adjust = try review(data)
        try Purchases.apply(.correct(id: "m", store: "訂正店", amount: 250), to: bought,
                            review: adjust, in: &data, today: today)
        XCTAssertEqual(Checkout.remainingYen(try XCTUnwrap(expenses(data).first)), -50)
        let undo = try review(data)
        try Purchases.apply(.undoLatest, to: riceItem, review: undo, in: &data, today: today)
        let receipt = try XCTUnwrap(expenses(data).first)
        XCTAssertEqual(expenses(data).count, 1)
        XCTAssertEqual(receipt["amount"], 800)
        XCTAssertEqual(receipt["categoryId"], "food")
        XCTAssertEqual(Checkout.remainingYen(receipt), 250)
        XCTAssertEqual(receipt["purchaseLinks"].items.map { $0["purchaseId"] }, ["m", "b"])
        XCTAssertTrue(ShoppingValidation.isShoppingList(data["shoppingItems"], today: today))
        XCTAssertEqual(try BudgetValidation.validateLedger(data["budgetData"]), ["m", "b"])
    }

    func testBuyingAfterReceiptUsesItsCategoryAndOverAllocationNeedsManualSelection() throws {
        let first = item(), second = item("bread", name: "パン")
        var data = payload([first, second])
        let receiptChoice = try review(data, category: "food")
        let receipt = try Checkout.applyReceipt(receiptChoice, amount: 800, to: &data)
        let exact = Checkout.Selection(.purchase, data: data, date: today, amount: 800)
        XCTAssertTrue(exact.automatic)
        let bought = try Purchases.apply(record("full", 800), to: first, review: exact.review, in: &data, today: today)
        XCTAssertEqual(expenses(data).count, 1)
        XCTAssertEqual(expenses(data).first?["categoryId"], "food")
        let adjust = try review(data)
        try Purchases.apply(.correct(id: "full", store: "駅", amount: 700), to: bought, review: adjust, in: &data, today: today)
        var partial = Checkout.Selection(.purchase, data: data, date: today, amount: 200)
        XCTAssertNil(partial.review)
        partial.select(receipt["id"].string)
        try Purchases.apply(record("discount", 200), to: second, review: partial.review, in: &data, today: today)
        XCTAssertEqual(expenses(data).count, 1)
        XCTAssertEqual(Checkout.remainingYen(try XCTUnwrap(expenses(data).first)), -100)
        XCTAssertEqual(expenses(data).first?["amount"], 800)
    }
}

extension ShoppingTests {
    func testRepeatBuyKeepsHistoricalSnapshotAndUndoRestoresOnlyUneditedDates() throws {
        let plan = item(kind: "repeat")
        var data = payload([plan])
        let first = try Purchases.apply(record("p1", nil, date: "2026-12-19"), to: plan, in: &data, today: today)
        let original = first["schedule"]
        XCTAssertEqual(original["due"], "2027-01-02")
        let second = try Purchases.apply(record("p2", 0), to: first, in: &data, today: today)
        XCTAssertEqual(second["schedule"]["days"], 12)
        XCTAssertEqual(second["schedule"]["due"], "2027-01-10")
        XCTAssertEqual(second["schedule"]["extra"], "web")
        XCTAssertEqual(second["purchases"].items.first?["before"], original)
        XCTAssertEqual(second["purchases"].items.first?["after"], second["schedule"])
        let third = try Purchases.apply(record("p3", 0), to: second, in: &data, today: today)
        XCTAssertEqual(third["schedule"]["days"], 12)
        XCTAssertEqual(third["purchases"].items.map { $0["id"] }, ["p3", "p2", "p1"])
        let undoThird = try Purchases.apply(.undoLatest, to: third, in: &data, today: today)
        XCTAssertEqual(undoThird["purchases"], second["purchases"])
        let undoSecond = try Purchases.apply(.undoLatest, to: undoThird, in: &data, today: today)
        XCTAssertEqual(undoSecond["schedule"], original)
        var edited = undoSecond
        edited["schedule"]["automatic"] = false
        edited["schedule"]["days"] = 33
        edited["schedule"]["due"] = "2027-05-01"
        data["shoppingItems"] = [edited]
        let undoFirst = try Purchases.apply(.undoLatest, to: edited, in: &data, today: today)
        XCTAssertEqual(undoFirst["schedule"], ["days": 33, "automatic": false, "due": "2027-05-01",
                                               "deferred": false, "extra": "web"])
        XCTAssertEqual(undoFirst["purchases"], [])
    }

    func testInvalidDateRepeatedSaveOrStaleItemDoesNotChangeEitherSide() throws {
        let plan = item(kind: "repeat")
        var data = payload([plan])
        let first = try Purchases.apply(record("p1", 0, date: "2026-12-19"), to: plan, in: &data, today: today)
        let snapshot = data
        for date in ["2026-12-30", "2026-12-18", "2026-02-29"] {
            XCTAssertThrowsError(try Purchases.apply(record("p2", 0, date: date), to: first, in: &data, today: today))
        }
        let choice = try review(data)
        XCTAssertThrowsError(try Purchases.apply(record("p1", 300), to: first, review: choice, in: &data, today: today))
        XCTAssertThrowsError(try Purchases.apply(record("p2", 300), to: plan, review: choice, in: &data, today: today))
        XCTAssertThrowsError(try Purchases.apply(.correct(id: "ghost", store: "", amount: 1), to: first,
                                                 review: choice, in: &data, today: today))
        XCTAssertEqual(data, snapshot)
        data["shoppingItems"].items[0]["note"] = "同期後"
        let latest = data
        XCTAssertThrowsError(try Purchases.apply(record("p2", 300), to: first, review: choice, in: &data, today: today))
        XCTAssertEqual(data, latest)
    }

    func testLegacyCorrectionDoesNotPostAndDoesNotLoseUnknownKeys() throws {
        var old = item()
        old["purchases"] = [["name": "牛乳", "id": "old", "date": "2026-11-29", "amount": .null,
                             "kind": "once", "store": "商店", "product": "低脂肪乳", "before": .null, "after": .null,
                             "source": ["client": 1]]]
        old["done"] = true
        var data = payload([old])
        let change = Purchases.Change.correct(id: "old", store: "スーパー", amount: 380)
        let corrected = try Purchases.apply(change, to: old, in: &data, today: today)
        let entry = try XCTUnwrap(corrected["purchases"].items.first)
        XCTAssertEqual(entry["amount"], 380)
        XCTAssertEqual(entry["store"], "スーパー")
        XCTAssertEqual(entry["product"], "低脂肪乳")
        XCTAssertEqual(entry["source"], ["client": 1])
        XCTAssertNil(entry.fields["budget"])
        let reopened = try Purchases.apply(.undoLatest, to: corrected, in: &data, today: today)
        XCTAssertEqual(reopened["done"], false)
        XCTAssertEqual(reopened["newKey"], 5)
        XCTAssertEqual(data["budgetData"]["expenses"], [:])
    }

    func testStandaloneUndoRequiresReviewAndCannotRemoveAnUnrelatedPayment() throws {
        let first = item(), second = item("bread", name: "パン")
        var data = payload([first, second])
        let choice = try review(data)
        let bought = try Purchases.apply(record("first", 200), to: first, review: choice, in: &data, today: today)
        XCTAssertThrowsError(try Purchases.apply(record("first", 0), to: bought, in: &data, today: today))
        let secondChoice = try review(data)
        try Purchases.apply(record("second", 200), to: second, review: secondChoice, in: &data, today: today)
        let saved = data
        XCTAssertThrowsError(try Purchases.apply(.undoLatest, to: bought, in: &data, today: today))
        XCTAssertThrowsError(try Purchases.apply(.undoLatest, to: bought, review: secondChoice, in: &data, today: today))
        XCTAssertEqual(data, saved)
        let undo = try review(data)
        let reopened = try Purchases.apply(.undoLatest, to: bought, review: undo, in: &data, today: today)
        XCTAssertEqual(reopened["done"], false)
        XCTAssertEqual(reopened["purchases"], [])
        XCTAssertEqual(expenses(data).count, 1)
        XCTAssertNil(expenses(data).first?.fields["categoryId"])
        XCTAssertEqual(expenses(data).first?["purchaseLinks"].items.first?["purchaseId"], "second")
    }
}

extension ShoppingTests {
    func testNewItemDoesNotImportTodoAndOpeningOrDuplicateSaveDoesNotCreateRecords() throws {
        var data = payload([])
        XCTAssertTrue(try ShoppingList(data, today: today).once.isEmpty)
        var draft = ShoppingItemDraft()
        draft.name = "　 "
        XCTAssertThrowsError(try draft.save(in: &data, today: today))
        draft.name = " お米 "
        draft.note = " 2 kg "
        let saved = try draft.save(in: &data, today: today)
        XCTAssertEqual(saved["name"], "お米")
        XCTAssertEqual(saved["kind"], "once")
        XCTAssertEqual(saved["schedule"], .null)
        XCTAssertEqual(saved["note"], "2 kg")
        XCTAssertEqual(saved["purchases"], [])
        XCTAssertEqual(saved["offers"], [])
        XCTAssertThrowsError(try draft.save(in: &data, today: today))
        XCTAssertEqual(data["shoppingItems"], [saved])
        XCTAssertEqual(data["todoLists"], [["id": "keep", "name": "別の予定"]])
        data["shoppingItems"] = [["name": "読み取り不能"]]
        XCTAssertThrowsError(try ShoppingList(data, today: today))
        var another = ShoppingItemDraft()
        another.name = "豆腐"
        XCTAssertThrowsError(try another.save(in: &data, today: today))
        XCTAssertEqual(data["shoppingItems"], [["name": "読み取り不能"]])
    }

    func testManualDuePersistsAcrossIntervalChangesAndCanBeRecalculatedFromLatestPurchase() throws {
        var data = payload([])
        var entry = ShoppingItemDraft(kind: .recurring)
        entry.name = "洗剤"
        for invalid in ["", "0", "1.2", "3651", "99999999999999999"] {
            entry.interval = invalid
            XCTAssertThrowsError(try entry.save(in: &data, today: today))
        }
        entry.interval = "７"
        XCTAssertEqual(entry.due(today: today), "2027-01-05")
        entry.manualDue = "2027-02-29"
        XCTAssertThrowsError(try entry.save(in: &data, today: today))
        entry.manualDue = "2027-02-01"
        entry.interval = "14"
        entry.automatic = false
        let plan = try entry.save(in: &data, today: today)
        XCTAssertEqual(plan["schedule"], ["days": 14, "due": "2027-02-01", "automatic": false, "deferred": false])
        let bought = try Purchases.apply(record("p", 0, date: "2026-12-21"), to: plan, in: &data, today: today)
        var edit = ShoppingItemDraft(bought)
        edit.interval = "10"
        XCTAssertEqual(edit.due(today: today), "2026-12-31")
        edit.manualDue = "2027-03-03"
        edit.interval = "12"
        XCTAssertEqual(edit.due(today: today), "2027-03-03")
        edit.recalculate()
        let changed = try edit.save(in: &data, today: today)
        XCTAssertEqual(changed["schedule"]["due"], "2027-01-02")
        XCTAssertEqual(changed["purchases"].items.first?["after"]["due"], "2027-01-04")
        let undone = try Purchases.apply(.undoLatest, to: changed, in: &data, today: today)
        XCTAssertEqual(undone["schedule"]["due"], "2027-01-02")
    }

    func testDueOrderSnoozeAndEditingKeepOnlyIntendedSuggestionsAndPreserveNewFields() throws {
        let plan = item(kind: "repeat")
        var earlier = item("a", name: "パン", kind: "repeat")
        earlier["schedule"]["due"] = "2026-12-28"
        var future = item("b", name: "麦茶", kind: "repeat")
        future["schedule"]["due"] = "2027-01-01"
        let once = item("c", name: "りんご")
        let wish = item("d", name: "炊飯器", kind: "wish")
        var data = payload([plan, once, wish, earlier, future])
        let list = try ShoppingList(data, today: today)
        XCTAssertEqual(list.recurring.map(\.shoppingID), ["a", "milk", "b"])
        XCTAssertEqual(list.suggested.map(\.shoppingID), ["a", "milk"])
        XCTAssertEqual(list.once.map(\.shoppingID), ["c"])
        XCTAssertEqual(list.wishes.map(\.shoppingID), ["d"])
        XCTAssertEqual(try ShoppingList(data, today: "2026-12-30").suggested.map(\.shoppingID), ["a", "milk", "b"])
        XCTAssertThrowsError(try ShoppingItems.snooze(future, today: today, in: &data))
        let deferred = try ShoppingItems.snooze(plan, today: today, in: &data)
        XCTAssertThrowsError(try ShoppingItems.snooze(plan, today: today, in: &data))
        XCTAssertEqual(try ShoppingList(data, today: today).suggested.map(\.shoppingID), ["a"])
        var edit = ShoppingItemDraft(deferred)
        edit.name = "ミルク"
        edit.automatic = false
        let renamed = try edit.save(in: &data, today: today)
        XCTAssertEqual(renamed["schedule"]["deferred"], true)
        XCTAssertEqual(renamed["schedule"]["extra"], "web")
        var reschedule = ShoppingItemDraft(renamed)
        reschedule.manualDue = "2026-12-30"
        let moved = try reschedule.save(in: &data, today: today)
        XCTAssertEqual(moved["schedule"]["deferred"], false)
        XCTAssertEqual(moved["newKey"], 5)
        XCTAssertEqual(try ShoppingList(data, today: today).suggested.map(\.shoppingID), ["a", "milk"])
    }

    func testWishOffersRetainOrderUnknownKeysAndSafeLinksWhenAnotherItemChanges() throws {
        let wish = item("wish", name: "お茶", kind: "wish")
        var data = payload([wish, item()])
        var a = ProductDraft(wish)
        a.product = "　煎茶　"
        a.store = " 専門店 "
        a.amount = "３８０"
        a.url = " https://example.com/お茶 "
        a.note = " 200 g "
        data["shoppingItems"].items[1]["note"] = "別端末で編集"
        let added = try a.save(in: &data)
        XCTAssertEqual(data["shoppingItems"].items.last?["note"], "別端末で編集")
        var offer = try XCTUnwrap(added["offers"].items.first)
        XCTAssertEqual(offer["product"], "煎茶")
        XCTAssertEqual(offer["store"], "専門店")
        XCTAssertEqual(offer["amount"], 380)
        XCTAssertEqual(offer["note"], "200 g")
        XCTAssertEqual(offer["url"], "https://example.com/%E3%81%8A%E8%8C%B6")
        XCTAssertThrowsError(try a.save(in: &data))
        var extended = added
        offer["later"] = 4
        extended["offers"] = [offer]
        data["shoppingItems"].items[0] = extended
        var b = ProductDraft(extended)
        b.product = "玉露"
        let compared = try b.save(in: &data)
        let second = try XCTUnwrap(compared["offers"].items.last)
        XCTAssertNotEqual(second["id"], offer["id"])
        XCTAssertEqual(second["amount"], .null)
        var change = ProductDraft(compared, offer: offer)
        change.amount = "0"
        let updated = try change.save(in: &data)
        XCTAssertEqual(updated["offers"].items.first?["id"], offer["id"])
        XCTAssertEqual(updated["offers"].items.first?["later"], 4)
        XCTAssertEqual(updated["offers"].items.first?["amount"], 0)
        XCTAssertThrowsError(try ShoppingItems.removeOffer(offer, from: updated, in: &data))
        let remaining = try ShoppingItems.removeOffer(second, from: updated, in: &data)
        XCTAssertEqual(remaining["offers"].items.map { $0["product"] }, ["煎茶"])
    }

    func testUnsafeLinksAndBadPricesDoNotCreateOffers() throws {
        let wish = item(kind: "wish")
        var data = payload([wish])
        var draft = ProductDraft(wish)
        XCTAssertThrowsError(try draft.save(in: &data))
        draft.product = "牛乳"
        for link in ["javascript:alert(0)", "//example.com", "https://a:b@example.com", "https://x.com\\@a.com",
                     "https:/example.com", "http://example.com\n/x", "intent://test"] {
            draft.url = link
            XCTAssertThrowsError(try draft.save(in: &data), link)
        }
        draft.url = ""
        draft.amount = "1.01"
        XCTAssertThrowsError(try draft.save(in: &data))
        XCTAssertEqual(data["shoppingItems"], [wish])
    }

    func testReopenRenameChangeKindAndRemoveKeepHistoryNamesAndLedger() throws {
        let wish = item(kind: "wish")
        let other = item("bread", name: "パン")
        var data = payload([wish, other])
        let first = try review(data)
        let paid = try Purchases.apply(record("p1", 250), to: wish, review: first, in: &data, today: today)
        XCTAssertTrue(try ShoppingList(data, today: today).wishes.isEmpty)
        let opened = try ShoppingItems.reopen(paid, in: &data)
        XCTAssertEqual(try ShoppingList(data, today: today).wishes.map(\.shoppingID), ["milk"])
        let bought = try Purchases.apply(record("p2", nil), to: opened, in: &data, today: today)
        try Purchases.apply(record("p3", nil, date: "2026-12-01"), to: other, in: &data, today: today)
        var edit = ShoppingItemDraft(bought)
        edit.name = "豆乳"
        edit.kind = .once
        let renamed = try edit.save(in: &data, today: today)
        XCTAssertEqual(renamed["done"], false)
        XCTAssertEqual(renamed["purchases"].items.first?["name"], "牛乳")
        XCTAssertEqual(try ShoppingList(data, today: today).history.map(\.id), ["p2", "p1", "p3"])
        let ledger = data["budgetData"]
        XCTAssertThrowsError(try ShoppingItems.remove(bought, in: &data))
        try ShoppingItems.remove(renamed, in: &data)
        XCTAssertEqual(data["shoppingItems"].items.map(\.shoppingID), ["bread"])
        XCTAssertEqual(data["budgetData"], ledger)
    }
}

extension ShoppingTests {
    private func receipt(_ id: String, amount: J = 800) -> J {
        ["id": .string(id), "date": .string(today), "amount": amount, "purchaseLinks": [], "categoryId": "food",
         "origin": "receipt", "createdAt": "2026-12-29T02:00:00.000Z"]
    }

    func testPurchaseDraftInheritsOnlyProductAndStoreAndFollowsTodayUntilManualDate() throws {
        var wish = item(kind: "wish")
        let offer: J = ["id": "o", "store": "市場", "product": "無調整", "amount": 300, "url": "", "note": "1 L"]
        wish["offers"] = [offer]
        var data = payload([wish])
        var draft = PurchaseDraft(wish, data: data, today: "2026-12-28", purpose: .record(offer))
        XCTAssertEqual(draft.amount, "")
        XCTAssertEqual(draft.product, "無調整")
        XCTAssertEqual(draft.store, "市場")
        draft.refreshToday(today)
        XCTAssertEqual(draft.date, "2026-12-29")
        draft.pickDate("2026-12-26")
        draft.refreshToday("2026-12-30")
        XCTAssertEqual(draft.date, "2026-12-26")
        XCTAssertEqual(draft.selection.date, "2026-12-26")
        draft.amount = "1.5"
        XCTAssertFalse(draft.canSave(today: today))
        XCTAssertThrowsError(try draft.save(in: &data, today: today))
        draft.amount = ""
        let saved = try draft.save(in: &data, today: today)
        XCTAssertEqual(saved["purchases"].items.first?["amount"], .null)
        XCTAssertEqual(saved["purchases"].items.first?["store"], "市場")
        XCTAssertTrue(expenses(data).isEmpty)
        var correction = PurchaseDraft(saved, data: data, today: today, purpose: .correct(try XCTUnwrap(saved["purchases"].items.first)))
        correction.amount = "３９８"
        correction.store = "駅"
        correction.pickDate(today)
        XCTAssertEqual(correction.date, "2026-12-26")
        try correction.save(in: &data, today: today)
        XCTAssertEqual(expenses(data).first?["date"], "2026-12-26")
        XCTAssertEqual(expenses(data).first?["amount"], 398)
    }

    func testReplacedReceiptCannotBeAcceptedUntilExplicitConfirmation() throws {
        let once = item()
        var data = payload([once])
        data["budgetData"]["expenses"]["2026-12"] = [receipt("a")]
        var draft = PurchaseDraft(once, data: data, today: today)
        draft.amount = "800"
        draft.store = "市場"
        XCTAssertEqual(draft.selection.review?.ids, ["a"])
        data["budgetData"]["expenses"]["2026-12"] = [receipt("b")]
        let changed = data
        XCTAssertThrowsError(try draft.save(in: &data, today: today))
        XCTAssertTrue(draft.selection.needsConfirmation)
        XCTAssertFalse(draft.canSave(today: today))
        draft.amount = "500"
        draft.amount = "800"
        XCTAssertThrowsError(try draft.save(in: &data, today: today))
        XCTAssertEqual(draft.store, "市場")
        XCTAssertEqual(data, changed)
        draft.selection.confirmLatest(data)
        XCTAssertEqual(draft.selection.review?.ids, ["b"])
        try draft.save(in: &data, today: today)
        XCTAssertEqual(expenses(data).count, 1)
        XCTAssertEqual(expenses(data).first?["id"], "b")
        XCTAssertEqual(expenses(data).first?["purchaseLinks"].items.count, 1)
    }

    func testMultipleCandidatesAndExplicitSeparateSurviveNewPaymentAndRenamedCategory() throws {
        let once = item()
        var data = payload([once])
        data["budgetData"]["expenses"]["2026-12"] = [receipt("a"), receipt("b")]
        var draft = PurchaseDraft(once, data: data, today: today)
        draft.amount = "800"
        XCTAssertFalse(draft.canSave(today: today))
        XCTAssertThrowsError(try draft.save(in: &data, today: today))
        draft.selection.select(nil)
        draft.selection.categoryID = "food"
        XCTAssertTrue(draft.canSave(today: today))
        data["budgetData"]["expenses"]["2026-12"] = [receipt("c")]
        data["budgetCategories"].items[0]["name"] = "食料品"
        XCTAssertThrowsError(try draft.save(in: &data, today: today))
        XCTAssertTrue(draft.selection.needsConfirmation)
        draft.selection.confirmLatest(data)
        XCTAssertNil(draft.selection.categoryID)
        XCTAssertFalse(draft.canSave(today: today))
        draft.selection.categoryID = "food"
        XCTAssertTrue(draft.canSave(today: today))
        try draft.save(in: &data, today: today)
        XCTAssertEqual(expenses(data).count, 2)
        XCTAssertEqual(expenses(data).first?["purchaseLinks"], [])
        XCTAssertEqual(expenses(data).last?["categoryId"], "food")
        XCTAssertEqual(expenses(data).last?["origin"], "shopping")
    }

    func testPostedCorrectionAndUndoRecheckBudgetAfterExpenseIsEditedOrRestored() throws {
        let once = item()
        var data = payload([once])
        let choice = try review(data)
        let bought = try Purchases.apply(record("p", 200), to: once, review: choice, in: &data, today: today)
        let entry = try XCTUnwrap(bought["purchases"].items.first)
        var edit = PurchaseDraft(bought, data: data, today: today, purpose: .correct(entry))
        edit.amount = "400"
        data["budgetData"]["expenses"]["2026-12"].items[0]["amount"] = 400
        data["budgetData"]["expenses"]["2026-12"].items[0]["purchaseLinks"].items[0]["amount"] = 400
        let ledger = data["budgetData"]
        XCTAssertThrowsError(try edit.save(in: &data, today: today))
        XCTAssertFalse(edit.canSave(today: today))
        edit.selection.confirmLatest(data)
        let corrected = try edit.save(in: &data, today: today)
        XCTAssertNil(corrected["purchases"].items.first?.fields["budget"])
        var undo = PurchaseDraft(corrected, data: data, today: today, purpose: .undoLatest)
        XCTAssertFalse(undo.needsReview)
        try undo.save(in: &data, today: today)
        XCTAssertEqual(data["budgetData"], ledger)
    }

    func testUndoAfterReceiptMergeRequiresReviewAndPreservesNewReceiptTotal() throws {
        let once = item()
        var data = payload([once])
        let choice = try review(data)
        let bought = try Purchases.apply(record("p", 200), to: once, review: choice, in: &data, today: today)
        var undo = PurchaseDraft(bought, data: data, today: today, purpose: .undoLatest)
        let merge = try review(data, [try XCTUnwrap(expenses(data).first?["id"].string)])
        try Checkout.applyReceipt(merge, amount: 800, to: &data)
        XCTAssertThrowsError(try undo.save(in: &data, today: today))
        XCTAssertTrue(undo.selection.needsConfirmation)
        XCTAssertFalse(undo.canSave(today: today))
        undo.selection.confirmLatest(data)
        try undo.save(in: &data, today: today)
        XCTAssertEqual(expenses(data).first?["amount"], 800)
        XCTAssertEqual(expenses(data).first?["purchaseLinks"], [])
        XCTAssertEqual(data["shoppingItems"].items.first?["purchases"], [])
    }

    @MainActor
    func testFailedSaveCanRetryWithSameDraftAndSessionChangeCannotCommitIt() async throws {
        XCTAssertEqual(AppLaunch.current, .testHost)
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let profiles = ProfileStore(directory: directory)
        let store = try await DailyStore.open(uid: "shopping-test", profiles: profiles, access: .localOnly)
        let once = item()
        try await store.edit { $0 = payload([once]) }
        let snapshot = store.data
        let revision = store.revision
        var draft = PurchaseDraft(once, data: snapshot, today: today)
        draft.amount = "２００"
        draft.selection.categoryID = "food"
        draft.store = "駅"
        do {
            try await store.edit {
                try draft.save(in: &$0, today: today)
                throw ProfileError.writeFailed
            }
            XCTFail("失敗を呼び出し元へ返す")
        } catch ProfileError.writeFailed {}
        XCTAssertEqual(store.data, snapshot)
        XCTAssertEqual(store.revision, revision)
        XCTAssertEqual(draft.amount, "２００")
        XCTAssertEqual(draft.store, "駅")
        XCTAssertEqual(draft.selection.categoryID, "food")
        XCTAssertTrue(draft.canSave(today: today))
        try await store.edit { try draft.save(in: &$0, today: today) }
        do {
            try await store.edit { try draft.save(in: &$0, today: today) }
            XCTFail("二重保存を拒否")
        } catch ShoppingError.changed {}
        XCTAssertEqual(store.revision, revision + 1)
        let latest = try XCTUnwrap(store.data["shoppingItems"].items.first)
        var undo = PurchaseDraft(latest, data: store.data, today: today, purpose: .undoLatest)
        store.invalidate()
        do {
            try await store.edit { try undo.save(in: &$0, today: today) }
            XCTFail("旧セッションからの変更を拒否")
        } catch ProfileError.inactive {}
        let reopened = try await DailyStore.open(uid: "shopping-test", profiles: profiles, access: .localOnly)
        XCTAssertEqual(expenses(reopened.data).count, 1)
        XCTAssertEqual(expenses(reopened.data).first?["amount"], 200)
        XCTAssertEqual(expenses(reopened.data).first?["categoryId"], "food")
        XCTAssertEqual(latest["purchases"].items.first?["budget"], "posted")
        XCTAssertEqual(reopened.data["shoppingItems"].items.first, latest)
    }
}

extension ShoppingTests {
    @MainActor
    func testOpeningShoppingViewsDoesNotCreateItemsOrChangeOutstandingPurchases() async throws {
        XCTAssertEqual(AppLaunch.current, .testHost)
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "shopping-view", profiles: ProfileStore(directory: directory),
                                              access: .localOnly)
        store.refreshClock(try XCTUnwrap(JST.date(today)))
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        func display<V: View>(_ view: V, name: String, compact: Bool = false) async throws {
            let revision = store.revision
            let data = store.data
            let page = view.environment(store).environment(AppNavigation())
                .environment(\.locale, Locale(identifier: "ja_JP"))
                .environment(\.dynamicTypeSize, compact ? .accessibility1 : .large)
                .preferredColorScheme(compact ? .dark : .light)
                .frame(width: compact ? 320 : nil, height: compact ? 740 : nil)
            window.rootViewController = UIHostingController(rootView: page)
            window.isHidden = false
            window.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(170))
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let attachment = XCTAttachment(image: image)
            attachment.name = "shopping-" + name
            attachment.lifetime = .keepAlways
            add(attachment)
            XCTAssertEqual(store.revision, revision)
            XCTAssertEqual(store.data, data)
        }
        try await display(NavigationStack { ShoppingView() }, name: "empty")
        XCTAssertEqual(store.revision, 0)
        let once = item()
        var plan = item("soap", name: "洗濯用洗剤", kind: "repeat")
        plan["note"] = "詰め替え用・無香料"
        var wish = item("pot", name: "電気ケトル", kind: "wish")
        let offer: J = ["id": "a", "product": "白 0.8 L", "store": "駅前店", "amount": 2980,
                        "url": "https://example.com/a", "note": "転倒時の湯漏れ防止機能付き"]
        wish["offers"] = [offer, ["id": "b", "product": "ステンレス 1 L", "store": "通販", "amount": 3300,
                                   "url": "", "note": "送料込み"]]
        var data = payload([once, plan, wish])
        let paid = try Purchases.apply(record("previous", 880, date: "2026-12-17"), to: plan,
                                       review: review(data, date: "2026-12-17"), in: &data, today: today)
        data["budgetData"]["expenses"]["2026-12"].items.append(receipt("match"))
        try await store.edit { $0 = data }
        try await display(NavigationStack { ShoppingView() }, name: "now")
        try await display(NavigationStack { ShoppingView() }, name: "narrow", compact: true)
        try await display(NavigationStack { ShoppingDetail(id: "pot") }, name: "offers")
        try await display(NavigationStack { ShoppingDetail(id: "soap") }, name: "history")
        try await display(ShoppingItemEditor(draft: ShoppingItemDraft(paid)) { _ in }, name: "edit")
        try await display(NavigationStack { ShoppingDetail(id: "pot") }, name: "offers-narrow", compact: true)
        try await display(ProductEditor(draft: ProductDraft(wish, offer: offer)), name: "candidate", compact: true)
        var buy = PurchaseDraft(once, data: data, today: today)
        buy.amount = "800"
        try await display(PurchaseEditor(draft: buy) { _ in }, name: "match")
        var change = PurchaseDraft(paid, data: data, today: today, purpose: .correct(try XCTUnwrap(paid["purchases"].items.first)))
        change.amount = "780"
        try await display(PurchaseEditor(draft: change) { _ in }, name: "adjust")
        let undo = PurchaseDraft(paid, data: data, today: today, purpose: .undoLatest)
        try await display(PurchaseEditor(draft: undo) { _ in }, name: "undo", compact: true)
    }
}

extension ShoppingTests {
    @MainActor
    func testQuickActionLocksOutSecondTapShowsNewIntervalAndClearsSuccessWhenStale() async throws {
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "shopping-actions", profiles: ProfileStore(directory: directory),
                                              access: .localOnly)
        var plan = item(kind: "repeat")
        plan["schedule"]["due"] = .string(JST.day(Date()))
        try await store.edit { $0 = payload([plan]) }
        let actions = ShoppingActions()
        func settle() async throws {
            let limit = ContinuousClock.now.advanced(by: .seconds(3))
            while actions.busyID != nil && ContinuousClock.now < limit {
                try await Task.sleep(for: .milliseconds(10))
            }
            XCTAssertNil(actions.busyID)
        }
        actions.run(plan, store: store)
        XCTAssertEqual(actions.busyID, "milk")
        actions.run(plan, store: store)
        actions.buy(plan, store: store)
        XCTAssertNil(actions.sheet)
        try await settle()
        XCTAssertEqual(store.revision, 2)
        XCTAssertEqual(store.data["shoppingItems"].items.first?["schedule"]["days"], 17)
        XCTAssertTrue(actions.notice?.contains("17日ごと") == true)
        XCTAssertNil(actions.failure)
        actions.run(plan, store: store)
        try await settle()
        XCTAssertNil(actions.notice)
        XCTAssertNotNil(actions.failure)
        XCTAssertEqual(store.revision, 2)
    }

    func testRenamedSelectedReceiptCategoryRequiresConfirmationEvenIfAmountAndIdStayTheSame() throws {
        let once = item()
        var data = payload([once])
        data["budgetData"]["expenses"]["2026-12"] = [receipt("match")]
        var draft = PurchaseDraft(once, data: data, today: today)
        draft.amount = "800"
        XCTAssertEqual(draft.selection.review?.ids, ["match"])
        data["budgetCategories"].items[0]["name"] = "飲料"
        let changed = data
        XCTAssertThrowsError(try draft.save(in: &data, today: today))
        XCTAssertTrue(draft.selection.needsConfirmation)
        XCTAssertFalse(draft.canSave(today: today))
        XCTAssertEqual(data, changed)
        draft.selection.confirmLatest(data)
        XCTAssertEqual(draft.selection.day?.category("food"), "飲料")
        try draft.save(in: &data, today: today)
        XCTAssertEqual(expenses(data).count, 1)
        XCTAssertEqual(expenses(data).first?["categoryId"], "food")
    }

    func testPendingStillSavesWithUnreadableBudgetAndPaidCorrectionNeverOverwritesIt() throws {
        let once = item()
        var data = payload([once])
        data["budgetData"]["expenses"] = ["2026-12": [["amount": "破損"]]]
        var draft = PurchaseDraft(once, data: data, today: today)
        draft.amount = "0"
        let pending = try draft.save(in: &data, today: today)
        let original = data
        let entry = try XCTUnwrap(pending["purchases"].items.first)
        var edit = PurchaseDraft(pending, data: data, today: today, purpose: .correct(entry))
        edit.amount = "100"
        XCTAssertFalse(edit.canSave(today: today))
        XCTAssertThrowsError(try edit.save(in: &data, today: today))
        XCTAssertEqual(data, original)
    }

    func testNoInvisibleCharactersInPriceOtherThanWebWhitespace() {
        XCTAssertEqual(ShoppingInput.parseYen("\u{FEFF}２００\u{3000}"), 200)
        XCTAssertNil(ShoppingInput.parseYen("\u{85}5"))
        XCTAssertNil(ShoppingInput.parseYen("\u{200B}200"))
    }
}

extension ShoppingTests {
    @MainActor
    func testRepeatPurchaseNoticeUsesSavedDueAndBothIntervalsWithAndWithoutPayment() async throws {
        for amount in ["", "199"] {
            let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
            defer { try? FileManager.default.removeItem(at: directory) }
            let store = try await DailyStore.open(uid: "notice", profiles: ProfileStore(directory: directory),
                                                  access: .localOnly)
            let plan = item(kind: "repeat")
            var data = payload([plan])
            let first = try Purchases.apply(record("first", nil, date: "2026-12-10"), to: plan, in: &data, today: today)
            try await store.edit { $0 = data }
            let now = try XCTUnwrap(JST.date("2026-12-20"))
            var draft = PurchaseDraft(first, data: data, today: "2026-12-20")
            draft.amount = amount
            let form = Binding(get: { draft }, set: { draft = $0 })
            let notice = try await PurchaseEditor.submit(draft, to: store, form: form, now: { now })
            XCTAssertTrue(notice.contains("次回 2027年1月1日"), notice)
            XCTAssertTrue(notice.contains("14日ごと → 12日ごと"), notice)
            if !amount.isEmpty { XCTAssertTrue(notice.contains("支出"), notice) }
            XCTAssertEqual(expenses(store.data).count, amount.isEmpty ? 0 : 1)
            XCTAssertTrue(try ShoppingList(store.data, today: "2026-12-20").suggested.isEmpty)
        }
    }

    @ProfileDisk
    private static func holdProfileDisk(_ gate: DispatchSemaphore, locked: XCTestExpectation) {
        locked.fulfill()
        _ = gate.wait(timeout: .now() + 5)
    }

    @MainActor
    func testQueuedSaveCrossingMidnightCannotUseNextDaysMatchingReceipt() async throws {
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "midnight", profiles: ProfileStore(directory: directory),
                                              access: .localOnly)
        let once = item()
        var data = payload([once])
        var tomorrow = receipt("new")
        tomorrow["date"] = "2026-12-30"
        data["budgetData"]["expenses"]["2026-12"] = [receipt("old"), tomorrow]
        try await store.edit { $0 = data }
        let before = try XCTUnwrap(JST.date("2026-12-30")).addingTimeInterval(-1)
        store.refreshClock(before)
        var draft = PurchaseDraft(once, data: data, today: today)
        draft.amount = "800"
        draft.store = "市場"
        let form = Binding(get: { draft }, set: { draft = $0 })
        let confirmed = draft
        XCTAssertEqual(confirmed.selection.review?.ids, ["old"])

        // 先に別の保存を実行し、ディスク待ちの間に実際の DailyStore の編集待ち行列へ購入を入れる。
        let gate = DispatchSemaphore(value: 0)
        let locked = expectation(description: "ディスク処理が待機中")
        let blocker = Task { await Self.holdProfileDisk(gate, locked: locked) }
        defer { gate.signal() }
        await fulfillment(of: [locked], timeout: 2)
        let entered = expectation(description: "先行保存を開始")
        let writing = Task { @MainActor in
            try await store.editLocal {
                $0["test"] = true
                entered.fulfill()
            }
        }
        await fulfillment(of: [entered], timeout: 2)
        let submitted = expectation(description: "購入を送信")
        let pending = Task { @MainActor in
            submitted.fulfill()
            return try await PurchaseEditor.submit(confirmed, to: store, form: form, now: { store.now })
        }
        await fulfillment(of: [submitted], timeout: 2)
        store.refreshClock(before.addingTimeInterval(1))
        draft.refreshToday(store.today)
        XCTAssertEqual(draft.selection.review?.ids, ["new"])
        XCTAssertNil(store.local.fields["test"])
        gate.signal()
        await blocker.value
        try await writing.value
        do {
            let notice = try await pending.value
            XCTFail("未確認の翌日の会計で保存した \(notice)")
        } catch ShoppingError.dayChanged {}
        XCTAssertEqual(store.data["shoppingItems"].items.first?["purchases"], [])
        XCTAssertEqual(expenses(store.data).map { $0["purchaseLinks"] }, [[], []])
        XCTAssertEqual(store.revision, 1)
        XCTAssertEqual(draft.amount, "800")
        XCTAssertEqual(draft.store, "市場")
        draft.pickDate("2026-12-29")
        _ = try await PurchaseEditor.submit(draft, to: store, form: form, now: { store.now })
        XCTAssertEqual(expenses(store.data).map { $0["purchaseLinks"].items.count }, [1, 0])
        XCTAssertEqual(store.data["shoppingItems"].items.first?["purchases"].items.first?["date"], "2026-12-29")
    }

    @MainActor
    func testSubmissionConflictUpdatesFormAndRequiresReconfirmationBeforeRetry() async throws {
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "recheck", profiles: ProfileStore(directory: directory),
                                              access: .localOnly)
        let once = item()
        var data = payload([once])
        data["budgetData"]["expenses"]["2026-12"] = [receipt("a")]
        var draft = PurchaseDraft(once, data: data, today: today)
        draft.amount = "800"
        draft.store = "商店"
        let form = Binding(get: { draft }, set: { draft = $0 })
        data["budgetData"]["expenses"]["2026-12"] = [receipt("b")]
        try await store.edit { $0 = data }
        let now = try XCTUnwrap(JST.date(today))
        do {
            _ = try await PurchaseEditor.submit(draft, to: store, form: form, now: { now })
            XCTFail("同額の別支出を受理")
        } catch BudgetError.changed {}
        XCTAssertEqual(draft.store, "商店")
        XCTAssertTrue(draft.selection.needsConfirmation)
        XCTAssertFalse(draft.canSave(today: today))
        XCTAssertEqual(store.data, data)
        draft.selection.confirmLatest(store.data)
        XCTAssertTrue(draft.canSave(today: today))
        _ = try await PurchaseEditor.submit(draft, to: store, form: form, now: { now })
        XCTAssertEqual(expenses(store.data).count, 1)
        XCTAssertEqual(expenses(store.data).first?["id"], "b")
        XCTAssertEqual(expenses(store.data).first?["purchaseLinks"].items.count, 1)
    }
}

extension ShoppingTests {
    @MainActor
    func testSubmissionChecksClockEvenBeforeScreenRefreshAndAllowsManualEarlierDate() async throws {
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "clock", profiles: ProfileStore(directory: directory),
                                              access: .localOnly)
        let once = item()
        try await store.edit { $0 = payload([once]) }
        store.refreshClock(try XCTUnwrap(JST.date(today)))
        let midnight = try XCTUnwrap(JST.date("2026-12-30"))
        var draft = PurchaseDraft(once, data: store.data, today: today)
        draft.amount = "198"
        let form = Binding(get: { draft }, set: { draft = $0 })
        do {
            _ = try await PurchaseEditor.submit(draft, to: store, form: form, now: { midnight })
            XCTFail("日付が変わった自動設定の購入を保存")
        } catch ShoppingError.dayChanged {}
        XCTAssertEqual(store.data["shoppingItems"].items.first?["purchases"], [])
        XCTAssertTrue(expenses(store.data).isEmpty)
        XCTAssertEqual(draft.date, "2026-12-30")
        XCTAssertEqual(draft.amount, "198")
        draft.pickDate("2026-12-27")
        _ = try await PurchaseEditor.submit(draft, to: store, form: form, now: { midnight })
        XCTAssertEqual(expenses(store.data).first?["date"], "2026-12-27")
        XCTAssertEqual(expenses(store.data).first?["amount"], 198)
    }

    @MainActor
    func testSubmissionValidationAndDiskErrorsRetainExplicitSeparatePaymentForRetry() async throws {
        let files = FileManager.default
        let root = files.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? files.removeItem(at: root) }
        let directory = root.appending(path: "records", directoryHint: .isDirectory)
        let backup = root.appending(path: "backup", directoryHint: .isDirectory)
        let store = try await DailyStore.open(uid: "retry", profiles: ProfileStore(directory: directory),
                                              access: .localOnly)
        let once = item()
        var data = payload([once])
        data["budgetData"]["expenses"]["2026-12"] = [receipt("other")]
        try await store.edit { $0 = data }
        let now = try XCTUnwrap(JST.date(today))
        var draft = PurchaseDraft(once, data: data, today: today)
        let form = Binding(get: { draft }, set: { draft = $0 })
        draft.amount = "-800"
        do {
            _ = try await PurchaseEditor.submit(draft, to: store, form: form, now: { now })
            XCTFail("不正な金額で保存")
        } catch ShoppingError.amount {}
        XCTAssertEqual(draft.amount, "-800")
        draft.amount = "800"
        draft.selection.select(nil)
        draft.selection.categoryID = "food"
        try files.moveItem(at: directory, to: backup)
        let obstacle = root.appending(path: "records", directoryHint: .notDirectory)
        try Data("保存先がファイル".utf8).write(to: obstacle)
        do {
            _ = try await PurchaseEditor.submit(draft, to: store, form: form, now: { now })
            XCTFail("書き込み失敗を呼び出し元に伝えていない")
        } catch ProfileError.writeFailed {}
        XCTAssertEqual(store.data, data)
        XCTAssertEqual(draft.amount, "800")
        XCTAssertEqual(draft.selection.review?.ids, [])
        XCTAssertEqual(draft.selection.review?.categoryID, "food")
        XCTAssertTrue(draft.canSave(today: today))
        try files.removeItem(at: obstacle)
        try files.moveItem(at: backup, to: directory)
        _ = try await PurchaseEditor.submit(draft, to: store, form: form, now: { now })
        XCTAssertEqual(expenses(store.data).count, 2)
        XCTAssertEqual(expenses(store.data).first?["purchaseLinks"], [])
        XCTAssertEqual(expenses(store.data).last?["origin"], "shopping")
        XCTAssertEqual(expenses(store.data).last?["categoryId"], "food")
    }
}
