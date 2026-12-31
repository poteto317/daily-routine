import SwiftUI
import XCTest
@testable import DailyRoutine

final class BudgetTests: XCTestCase {
    private let date = "2026-12-24"
    private let month = "2026-12"
    private let food: J = ["id": "food", "name": "食費", "createdAt": "2026-01-01T00:00:00Z"]
    private let other: J = ["id": "old", "name": "日用品", "createdAt": "2026-01-01T00:00:00Z"]

    private func ledger(_ rows: [J] = []) -> J {
        var data = Payload.empty
        data["budgetCategories"] = [food, other]
        data["budgetData"]["expenses"][month] = .array(rows)
        data["budgetData"]["future"] = ["keep": true]
        return data
    }

    private func row(_ id: String, amount: J, origin: J? = nil, day: String? = nil) -> J {
        var expense: J = [
            "id": .string(id), "date": .string(day ?? date), "amount": amount,
            "createdAt": "2026-12-23T15:30:00.123Z", "categoryId": "old", "extra": ["value": 9],
        ]
        if let origin { expense["origin"] = origin }
        if origin == "shopping" {
            expense["purchaseLinks"] = [[
                "purchaseId": .string("buy-" + id), "date": expense["date"], "amount": amount, "future": true,
            ]]
        }
        return expense
    }

    private func review(_ data: J, _ ids: [String], category: String = "") throws -> Checkout.Review {
        .init(day: try Checkout.day(data, date: date), ids: ids, categoryID: category)
    }

    func testDiscountedReceiptCountsTwoPurchasesOnlyOnceAndPreservesFirstRecord() throws {
        let milk = row("milk", amount: 200, origin: "shopping")
        let bread = row("bread", amount: 300, origin: "shopping")
        var data = ledger([milk, bread])
        let selection = try review(data, ["bread", "milk"], category: "food")
        try Checkout.applyReceipt(selection, amount: 498, to: &data)
        let expenses = data["budgetData"]["expenses"][month].items
        XCTAssertEqual(expenses.count, 1)
        let receipt = try XCTUnwrap(expenses.first)
        XCTAssertEqual(receipt["amount"], 498)
        XCTAssertEqual(receipt["categoryId"], "food")
        XCTAssertEqual(receipt["id"], "milk")
        XCTAssertEqual(receipt["origin"], "receipt")
        XCTAssertEqual(receipt["purchaseLinks"].items.map { $0["purchaseId"] }, ["buy-milk", "buy-bread"])
        XCTAssertEqual(receipt["purchaseLinks"].items.first?["future"], true)
        XCTAssertEqual(receipt["extra"], ["value": 9])
        XCTAssertEqual(data["budgetData"]["future"], ["keep": true])
    }
}

extension BudgetTests {
    func testReceiptReusesPreviouslyAllocatedPaymentOnRescanAndKeepsUnselectedOrders() throws {
        let milk = row("milk", amount: 200, origin: "shopping")
        let manual = row("manual", amount: 250, origin: "manual")
        var existing = row("existing", amount: 800, origin: "receipt")
        existing["purchaseLinks"] = row("bread", amount: 300, origin: "shopping")["purchaseLinks"]
        existing["usedTime"] = "08:20"
        var data = ledger([milk, manual, existing])
        let first = try review(data, ["milk", "existing"])
        try Checkout.applyReceipt(first, amount: 800, to: &data)
        let saved = data
        let rows = data["budgetData"]["expenses"][month].items
        XCTAssertEqual(rows.map { $0["id"] }, ["manual", "existing"])
        let result = try XCTUnwrap(rows.last)
        XCTAssertEqual(result["usedTime"], "08:20")
        XCTAssertEqual(result["purchaseLinks"].items.count, 2)
        XCTAssertNil(result.fields["categoryId"])
        let rescan = try review(data, ["existing"])
        try Checkout.applyReceipt(rescan, amount: 800, to: &data)
        XCTAssertEqual(data, saved)
        let separate = try review(data, [])
        try Checkout.applyReceipt(separate, amount: 800, to: &data)
        XCTAssertEqual(data["budgetData"]["expenses"][month].items.count, 3)
    }

    func testRejectsWrongAmountAndConflictingOrDuplicateSelectionsAtomically() throws {
        let rows = [row("manual", amount: 500, origin: "manual"), row("legacy", amount: 500),
                    row("receipt", amount: 500, origin: "receipt"), row("otherDay", amount: 500, day: "2026-12-23")]
        let before = ledger(rows)
        var data = before
        for ids in [["manual"], ["legacy", "receipt"], ["receipt", "receipt"], ["otherDay"], ["missing"]] {
            let selected = try review(before, ids)
            XCTAssertThrowsError(try Checkout.applyReceipt(selected, amount: 500, to: &data))
            XCTAssertEqual(data, before)
        }
        let selected = try review(before, ["legacy"])
        for value in [0, -1, 499, 9_007_199_254_740_992] {
            XCTAssertThrowsError(try Checkout.applyReceipt(selected, amount: value, to: &data))
            XCTAssertEqual(data, before)
        }
        XCTAssertThrowsError(try Checkout.day(data, date: "2026-02-29"))
    }

    func testDetectsCategoryRenameAndSameDayReplacementBeforePosting() throws {
        let before = ledger([row("receipt", amount: 500, origin: "receipt")])
        let checked = try review(before, ["receipt"], category: "food")
        for index in [0, 1] {
            var data = before
            data["budgetCategories"].items[index]["name"] = "改名後"
            let newer = data
            XCTAssertThrowsError(try Checkout.applyReceipt(checked, amount: 500, to: &data))
            XCTAssertEqual(data, newer)
        }
        var changed = before
        changed["budgetData"]["expenses"][month].items[0]["extra"] = "changed"
        XCTAssertThrowsError(try Checkout.applyReceipt(checked, amount: 500, to: &changed))
        var otherDay = before
        otherDay["budgetData"]["expenses"]["2026-11"] = [row("nov", amount: 1, day: "2026-11-30")]
        try Checkout.applyReceipt(checked, amount: 500, to: &otherDay)
        XCTAssertEqual(otherDay["budgetData"]["expenses"]["2026-11"].items.first?["id"], "nov")
    }
}

extension BudgetTests {
    func testOnlyOneExactCandidateIsSuggestedAndOldRecordsMustCoverThePurchase() throws {
        let milk = row("milk", amount: 200, origin: "shopping")
        let bread = row("bread", amount: 300, origin: "shopping")
        let receipt = row("existing", amount: 800, origin: "receipt")
        let old = row("old", amount: 800)
        let rows = [milk, bread, row("hand", amount: 200, origin: "manual"), old, receipt,
                    row("no", amount: 0), row("fraction", amount: 200.5), row("huge", amount: 9_007_199_254_740_992)]
        let scan = Checkout.matchExpenses(.receipt, day: rows, amount: 200)
        XCTAssertEqual(scan.candidates, [milk, bread])
        XCTAssertEqual(scan.suggested, ["milk"])
        XCTAssertNil(Checkout.matchExpenses(.receipt, day: rows, amount: 800).suggested)
        XCTAssertNil(Checkout.matchExpenses(.receipt, day: rows, amount: 500).suggested)
        XCTAssertEqual(Checkout.matchExpenses(.purchase, day: rows, amount: 900).candidates, [receipt])
        XCTAssertEqual(Checkout.matchExpenses(.purchase, day: rows, amount: 200).candidates, [old, receipt])
        XCTAssertEqual(Checkout.matchExpenses(.purchase, day: [old], amount: 800).suggested, ["old"])
        XCTAssertEqual(Checkout.matchExpenses(.purchase, day: [milk, bread], amount: 300).suggested, [])
        XCTAssertNil(Checkout.matchExpenses(.purchase, day: rows, amount: 800).suggested)
    }

    func testPartialAndDiscountedReceiptsNeverAutoAllocateAgainButCanBeRescanned() throws {
        var receipt = row("receipt", amount: 800, origin: "receipt")
        receipt["purchaseLinks"] = row("milk", amount: 200, origin: "shopping")["purchaseLinks"]
        XCTAssertEqual(Checkout.remainingYen(receipt), 600)
        for n in [600, 800] {
            let result = Checkout.matchExpenses(.purchase, day: [receipt], amount: n)
            XCTAssertEqual(result.candidates, [receipt])
            XCTAssertNil(result.suggested)
        }
        for n in [150, 200] {
            receipt["amount"] = .int(n)
            XCTAssertEqual(Checkout.matchExpenses(.purchase, day: [receipt], amount: n).candidates, [])
            XCTAssertEqual(Checkout.matchExpenses(.receipt, day: [receipt], amount: n).suggested, ["receipt"])
        }
        receipt["purchaseLinks"] = .array(Array(repeating: ["amount": 9_007_199_254_740_991], count: 2_000))
        XCTAssertEqual(Checkout.remainingYen(receipt), Decimal(string: "-18014398509481981800"))
    }

    func testChoiceSeparatesExplicitNewFromUnresolvedAndResetsOnAmountOrDateChange() throws {
        let data = ledger([row("one", amount: 200, origin: "shopping"), row("two", amount: 300, origin: "shopping")])
        var choice = Checkout.Selection(.receipt, data: data, date: date, amount: 200, categoryID: "food")
        XCTAssertTrue(choice.automatic)
        XCTAssertEqual(choice.review?.ids, ["one"])
        choice.select("one")
        XCTAssertNil(choice.review)
        choice.select(nil)
        XCTAssertEqual(choice.review?.ids, [])
        choice.change(date: date, amount: 498)
        XCTAssertNil(choice.review)
        choice.select("two")
        choice.select("one")
        XCTAssertEqual(choice.review?.ids, ["two", "one"])
        XCTAssertEqual(choice.review?.categoryID, "food")
        choice.change(date: "2026-12-25", amount: 498)
        XCTAssertEqual(choice.review?.ids, [])
        choice.change(date: date, amount: 498)
        XCTAssertNil(choice.review)
    }

    func testReceiptDecodeUsesOneBasedSentOrderAndNeverInfersMissingFields() throws {
        let sent: [J] = [["id": "clothes", "name": "衣料品"], ["id": "food", "name": "食費"]]
        let response: J = ["date": "2028-02-29", "amount": 498, "categoryIndex": 2]
        let draft = try XCTUnwrap(ReceiptDraft.decode(response, sent: sent))
        XCTAssertEqual(draft.date, "2028-02-29")
        XCTAssertEqual(draft.amount, "498")
        XCTAssertEqual(draft.categoryID, "food")
        for value in [J.null, "2", 0, 1.25, -1, 9_007_199_254_740_992, .int(Int.min)] {
            let raw: J = ["date": "2026-02-29", "amount": value, "categoryIndex": value]
            let invalid = try XCTUnwrap(ReceiptDraft.decode(raw, sent: sent))
            XCTAssertEqual(invalid.date, "")
            XCTAssertEqual(invalid.amount, "")
            XCTAssertEqual(invalid.categoryID, "")
        }
        XCTAssertNil(try ReceiptDraft.decode(.null, sent: sent))
        XCTAssertThrowsError(try ReceiptDraft.decode(["amount": 1], sent: sent))
        for text in ["0", "-1", "", "1.5", "1e2", "+1", " 80", "9007199254740992"] {
            XCTAssertNil(Expenses.parseYen(text, positive: true))
        }
        XCTAssertEqual(Expenses.parseYen("000498", positive: true), 498)
    }
}

extension BudgetTests {
    func testManualOrderUsesJapanTimeThenMillisecondsAndOriginalPosition() throws {
        var first = row("a", amount: 200)
        var second = row("b", amount: 300)
        second["createdAt"] = "2026-12-23T15:30:00.456Z"
        var third = row("c", amount: 300)
        third["usedTime"] = "00:29"
        var fourth = row("d", amount: 300)
        fourth["usedTime"] = ""
        let prior = row("prior", amount: 300, day: "2026-12-23")
        XCTAssertEqual(Expenses.usedTime(first), "00:30")
        XCTAssertEqual(Expenses.usedTime(fourth), "00:30")
        XCTAssertEqual(Expenses.sorted([first, second, third, fourth, prior]).map { $0["id"] }, ["b", "d", "a", "c", "prior"])
        first["createdAt"] = "bad"
        XCTAssertEqual(Expenses.usedTime(first), "00:00")
        let stamp = try Date("2026-01-01T15:01:00Z", strategy: .iso8601)
        var data = ledger()
        let entry = try Expenses.add(date: date, amount: 500, categoryID: "food", to: &data, today: date, now: stamp)
        XCTAssertEqual(entry["usedTime"], "00:01")
        XCTAssertEqual(entry["createdAt"], "2026-01-01T15:01:00.000Z")
        XCTAssertEqual(entry["origin"], "manual")
    }

    func testNoSpendIsOnlyForEarlierDatesAndStaleEditOrDeleteCannotOverwrite() throws {
        var data = ledger()
        for value in ["2026-02-29", "2026-12-24", "2026-12-25"] {
            XCTAssertThrowsError(try Expenses.add(date: value, amount: 0, to: &data, today: date))
        }
        let yesterday = try Expenses.add(date: "2026-12-23", amount: 0, to: &data, today: date)
        XCTAssertThrowsError(try Expenses.update(yesterday, changes: ["date": "2026-12-24"], in: &data, today: date))
        let next = try Expenses.update(yesterday, changes: ["date": "2026-12-25", "amount": 900], in: &data, today: date)
        XCTAssertThrowsError(try Expenses.delete(yesterday, in: &data))
        XCTAssertThrowsError(try Expenses.update(yesterday, changes: ["amount": 3], in: &data, today: date))
        XCTAssertThrowsError(try Expenses.update(next, changes: ["id": "forged"], in: &data, today: date))
        XCTAssertThrowsError(try Expenses.update(next, changes: ["amount": 1.5], in: &data, today: date))
        XCTAssertThrowsError(try Expenses.update(next, changes: ["categoryId": "gone"], in: &data, today: date))
        XCTAssertEqual(data["budgetData"]["expenses"][month].items, [next])
        try Expenses.delete(next, in: &data)
        XCTAssertThrowsError(try Expenses.delete(next, in: &data))
    }

    func testMonthMoveAndUndoCannotReviveDetachedShopOrReceiptLinks() throws {
        for origin: J in ["shopping", "receipt"] {
            var before = row("milk", amount: 200, origin: "shopping")
            before["origin"] = origin
            var data = ledger([before])
            let change: J = ["usedTime": "16:35", "categoryId": .null]
            let modified = try Expenses.update(before, changes: change, in: &data, today: date)
            XCTAssertEqual(modified["purchaseLinks"], before["purchaseLinks"])
            XCTAssertNil(modified.fields["categoryId"])
            let moved = try Expenses.update(modified, changes: ["date": "2027-01-03"], in: &data, today: date)
            XCTAssertEqual(data["budgetData"]["expenses"][month], [])
            XCTAssertEqual(data["budgetData"]["expenses"]["2027-01"], [moved])
            let restored = try Expenses.update(moved, changes: ["date": .string(date)], in: &data, today: date)
            XCTAssertEqual(restored["origin"], origin == "shopping" ? "manual" : "receipt")
            XCTAssertNil(restored.fields["purchaseLinks"])
            XCTAssertEqual(restored["extra"], before["extra"])
            XCTAssertEqual(restored["usedTime"], "16:35")
            XCTAssertEqual(restored["createdAt"], before["createdAt"])
            XCTAssertEqual(data["budgetData"]["expenses"]["2027-01"], [])
        }
    }

    func testOldExternalModificationIsReconciledBeforeApplyingTheNewAmount() throws {
        var shop = row("milk", amount: 200, origin: "shopping")
        shop["amount"] = 450
        var data = ledger([shop])
        let changed = try Expenses.update(shop, changes: ["amount": 200], in: &data, today: date)
        XCTAssertEqual(changed["origin"], "manual")
        XCTAssertNil(changed.fields["purchaseLinks"])
        XCTAssertEqual(try Checkout.day(data, date: date).expenses, [changed])
        var receipt = row("r", amount: 200, origin: "receipt")
        receipt["purchaseLinks"] = [["purchaseId": "p", "date": "2026-12-23", "amount": 200]]
        data = ledger([receipt])
        let moved = try Expenses.update(receipt, changes: ["date": "2026-12-23"], in: &data, today: date)
        XCTAssertNil(moved.fields["purchaseLinks"])
    }
}

extension BudgetTests {
    private func purchase(_ amount: J, id: String = "p", budget: J? = nil) -> J {
        var result: J = ["id": .string(id), "date": .string(date), "amount": amount,
                         "name": "牛乳", "store": "市場", "product": "", "kind": "once",
                         "before": .null, "after": .null, "note": "keep"]
        if let budget { result["budget"] = budget }
        return result
    }

    func testPurchaseBlankThenPostThenAdjustThenRemoveAndUndo() throws {
        for blank in [J.null, 0] {
            var data = ledger()
            let original = try Checkout.applyPurchase(before: nil, after: purchase(blank), review: nil, to: &data)
            XCTAssertEqual(original?["budget"], "pending")
            XCTAssertEqual(data["budgetData"]["expenses"][month], [])
            let ready = try review(data, [], category: "food")
            let paid = try Checkout.applyPurchase(before: original, after: purchase(200), review: ready, to: &data)
            XCTAssertEqual(paid?["budget"], "posted")
            let expense = try XCTUnwrap(data["budgetData"]["expenses"][month].items.first)
            XCTAssertEqual(expense["categoryId"], "food")
            XCTAssertEqual(expense["purchaseLinks"], [["purchaseId": "p", "date": "2026-12-24", "amount": 200]])
            let adjust = Checkout.Selection(.purchase, data: data, date: date, amount: 300, adjustment: paid)
            let changed = try Checkout.applyPurchase(before: paid, after: purchase(300), review: adjust.review, to: &data)
            let updated = try XCTUnwrap(data["budgetData"]["expenses"][month].items.first)
            XCTAssertEqual(updated["amount"], 300)
            XCTAssertEqual(updated["id"], expense["id"])
            XCTAssertEqual(updated["purchaseLinks"].items.first?["amount"], 300)
            let clear = try review(data, [])
            let pending = try Checkout.applyPurchase(before: changed, after: purchase(blank), review: clear, to: &data)
            XCTAssertEqual(pending?["budget"], "pending")
            XCTAssertEqual(data["budgetData"]["expenses"][month], [])
            let again = try Checkout.applyPurchase(before: pending, after: purchase(400), review: ready, to: &data)
            let undo = try review(data, [])
            XCTAssertNil(try Checkout.applyPurchase(before: again, after: nil, review: undo, to: &data))
            XCTAssertEqual(data["budgetData"]["expenses"][month], [])
        }
    }

    func testPostedPurchaseAdjustsOnlyItsOwnAllocationAndRespectsReceiptCategory() throws {
        var receipt = row("receipt", amount: 800, origin: "receipt")
        receipt["purchaseLinks"] = row("milk", amount: 200, origin: "shopping")["purchaseLinks"]
        var data = ledger([receipt])
        let ready = try review(data, ["receipt"], category: "food")
        let paid = try Checkout.applyPurchase(before: nil, after: purchase(600), review: ready, to: &data)
        let expense = try XCTUnwrap(data["budgetData"]["expenses"][month].items.first)
        XCTAssertEqual(expense["amount"], 800)
        XCTAssertEqual(expense["categoryId"], "old")
        XCTAssertEqual(Checkout.remainingYen(expense), 0)
        let correct = try review(data, [])
        let updated = try Checkout.applyPurchase(before: paid, after: purchase(700), review: correct, to: &data)
        XCTAssertEqual(Checkout.remainingYen(try XCTUnwrap(data["budgetData"]["expenses"][month].items.first)), -100)
        let undo = try review(data, [])
        try Checkout.applyPurchase(before: updated, after: nil, review: undo, to: &data)
        XCTAssertEqual(data["budgetData"]["expenses"][month], [receipt])
    }

    func testMissingHistoricalAndDeletedPurchasesNeverCreateNewExpenses() throws {
        var data = ledger()
        let legacy = try Checkout.applyPurchase(before: purchase(200), after: purchase(250), review: nil, to: &data)
        XCTAssertNil(legacy?.fields["budget"])
        let before = purchase(200, budget: "posted")
        let day = try review(data, [])
        let changed = try Checkout.applyPurchase(before: before, after: purchase(300), review: day, to: &data)
        XCTAssertEqual(changed?["budget"], "posted")
        XCTAssertEqual(data, ledger())
        XCTAssertThrowsError(try Checkout.applyPurchase(before: nil, after: purchase(100), review: nil, to: &data))
        XCTAssertThrowsError(try Checkout.applyPurchase(before: nil, after: purchase(1.5), review: day, to: &data))
        XCTAssertThrowsError(try Checkout.applyPurchase(before: before, after: purchase(300, id: "other"), review: day, to: &data))
        var prior = row("prior", amount: 200, origin: "shopping", day: "2026-11-01")
        prior["purchaseLinks"].items[0]["purchaseId"] = "p"
        data["budgetData"]["expenses"]["2026-11"] = [prior]
        XCTAssertThrowsError(try Checkout.applyPurchase(before: nil, after: purchase(200), review: day, to: &data))
        XCTAssertEqual(data["budgetData"]["expenses"][month], [])
    }
}

extension BudgetTests {
    private var income: J { ["id": "salary", "name": "給与", "amount": 9000, "createdAt": "old"] }
    private var rent: J { ["id": "rent", "name": "家賃", "amount": 5000, "createdAt": "same", "kind": "fixed"] }
    private var foodPlan: J { ["id": "meal", "name": "食費", "amount": 900, "createdAt": "old", "kind": "variable"] }

    func testMonthCountsZeroOnlyInThePastAndAlwaysIncludesTodayInTheDenominator() throws {
        var data = ledger([row("first", amount: 0, day: "2026-12-01"), row("also", amount: 10, day: "2026-12-01"),
                           row("zero", amount: 0, day: "2026-12-03"), row("today", amount: 70, day: "2026-12-05"),
                           row("future", amount: 0, day: "2026-12-06"), row("plan", amount: 220, day: "2026-12-31")])
        data["budgetIncomeItems"] = [income]
        data["budgetExpenseItems"] = [foodPlan, rent]
        let a = try Allowance(data)
        XCTAssertEqual(a.totalIncome, 9000)
        XCTAssertEqual(a.totalFixed, 5000)
        XCTAssertEqual(a.totalVariable, 900)
        XCTAssertEqual(a.allowance, 3100)
        let current = try BudgetMonth(data, month: month, today: "2026-12-05")
        XCTAssertTrue(current.isCurrentMonth)
        XCTAssertEqual(current.totalExpense, 300)
        XCTAssertEqual(current.remaining, 2800)
        XCTAssertEqual(current.todayExpense, 70)
        XCTAssertEqual(current.dailyBudget, 100)
        XCTAssertEqual(current.unenteredDays, 28)
        XCTAssertEqual(current.dailyRemainingBudget, 100)
        XCTAssertEqual(current.missing, ["2026-12-02", "2026-12-04"])
        let tomorrow = try BudgetMonth(data, month: month, today: "2026-12-06")
        XCTAssertEqual(tomorrow.todayExpense, 0)
        XCTAssertEqual(tomorrow.unenteredDays, 27)
        let earlier = try BudgetMonth(data, month: "2028-02", today: "2028-03-01")
        XCTAssertEqual(earlier.missing.count, 29)
        XCTAssertEqual(earlier.missing.last, "2028-02-29")
        XCTAssertEqual(earlier.unenteredDays, 0)
        XCTAssertEqual(earlier.dailyRemainingBudget, 0)
        XCTAssertFalse(earlier.isCurrentMonth)
        XCTAssertEqual(try BudgetMonth(data, month: "2027-01", today: date).missing, [])
        XCTAssertEqual(BudgetMonth.shift(month, by: 1), "2027-01")
        XCTAssertEqual(BudgetMonth.shift("2027-01", by: -1), "2026-12")
        XCTAssertNil(BudgetMonth.shift("0001-01", by: -1))
        XCTAssertNil(BudgetMonth.shift("9999-12", by: 1))
    }

    func testOverBudgetRetainsDeficitAndHistoricalAmountsWithoutRounding() throws {
        var data = ledger([row("fraction", amount: 6.5)])
        data["budgetExpenseItems"] = [rent]
        let report = try BudgetMonth(data, month: month, today: date)
        XCTAssertEqual(report.remaining, Decimal(string: "-5006.5"))
        XCTAssertEqual(report.dailyBudget, 0)
        XCTAssertLessThan(report.dailyRemainingBudget, 0)
        let original = try XCTUnwrap(report.expenses.first)
        let edited = try Expenses.update(original, changes: ["categoryId": "food"], in: &data, today: date)
        XCTAssertEqual(edited["amount"], 6.5)
        XCTAssertThrowsError(try BudgetMonth(data, month: "2026-13", today: date))
    }

    func testSettingsChangeOnlyOneItemAndKeepOrphanCategoryIDs() throws {
        var data = ledger([row("x", amount: 300)])
        var old = rent
        old["future"] = true
        data["budgetExpenseItems"] = [foodPlan, old]
        let renamed = try BudgetEntry.save(.variable, name: " 家賃 ", amount: 5500, original: old, in: &data)
        XCTAssertEqual(renamed["id"], "rent")
        XCTAssertEqual(renamed["name"], "家賃")
        XCTAssertEqual(renamed["kind"], "variable")
        XCTAssertEqual(renamed["createdAt"], "same")
        XCTAssertEqual(renamed["future"], true)
        XCTAssertEqual(data["budgetExpenseItems"], [foodPlan, renamed])
        XCTAssertThrowsError(try BudgetEntry.delete(.fixed, original: old, in: &data))
        XCTAssertThrowsError(try BudgetEntry.save(.fixed, name: "空", amount: 0, in: &data))
        XCTAssertThrowsError(try BudgetEntry.save(.income, name: " ", amount: 1, in: &data))
        let added = try BudgetEntry.save(.income, name: "給与", amount: 9000, in: &data)
        XCTAssertEqual(try Allowance(data).allowance, 2600)
        try BudgetEntry.delete(.income, original: added, in: &data)
        try BudgetEntry.delete(.category, original: other, in: &data)
        XCTAssertEqual(data["budgetData"]["expenses"][month].items.first?["categoryId"], "old")
        XCTAssertEqual(Checkout.categories(data), [food])
        data["budgetCategories"] = [food, food, other, ["id": "bad", "name": ""]]
        XCTAssertEqual(Checkout.categories(data), [other])
    }

    func testMonthlyFileIncludesOnlyRelevantCategoriesAndRows() throws {
        let entry = row("old", amount: 0)
        var unassigned = row("other", amount: 10)
        unassigned.fields["categoryId"] = nil
        var data = ledger([entry, unassigned])
        data["budgetData"]["expenses"]["2027-01"] = [row("next", amount: 1, day: "2027-01-01")]
        data["budgetIncomeItems"] = [income]
        let exported = try BudgetFiles.exportMonth(data, month: month)
        XCTAssertEqual(exported, ["budgetData": ["expenses": ["2026-12": [entry, unassigned]]], "budgetCategories": [other]])
        XCTAssertThrowsError(try BudgetFiles.exportMonth(data, month: "2026-10"))
    }

    func testAllowanceFilePreservesIDsAndNormalizesDuplicatesWithoutChangingExpenses() throws {
        var data = ledger([row("expense", amount: 900)])
        data["budgetIncomeItems"] = [income]
        data["budgetExpenseItems"] = [rent, foodPlan]
        let now = try Date("2026-12-25T01:00:00Z", strategy: .iso8601)
        var file = try BudgetFiles.exportAllowance(data, now: now)
        XCTAssertEqual(file, ["type": "daily-routine-budget-allowance", "version": 1,
                              "exportDate": "2026-12-25T01:00:00.000Z", "incomeItems": [income], "expenseItems": [rent, foodPlan]])
        file["incomeItems"] = [income, income, ["name": "  入金 ", "amount": 300, "unknown": true]]
        let parsed = try BudgetFiles.parseAllowance(file, now: now)
        XCTAssertEqual(parsed.incomeItems.first, income)
        XCTAssertEqual(Set(parsed.incomeItems.compactMap { $0["id"].string }).count, 3)
        XCTAssertEqual(parsed.incomeItems.last?["name"], "入金")
        XCTAssertEqual(parsed.incomeItems.last?["createdAt"], "2026-12-25T01:00:00.000Z")
        XCTAssertNil(parsed.incomeItems.last?.fields["unknown"])
        let before = data
        try parsed.apply(to: &data, expected: before)
        XCTAssertEqual(data["budgetExpenseItems"], [rent, foodPlan])
        XCTAssertEqual(data["budgetIncomeItems"].items.count, 3)
        XCTAssertEqual(data["budgetData"], before["budgetData"])
        XCTAssertThrowsError(try parsed.apply(to: &data, expected: before))
    }

    func testBadAllowanceFileCannotPartiallyReplaceEitherList() throws {
        var data = ledger()
        data["budgetIncomeItems"] = [income]
        data["budgetExpenseItems"] = [rent]
        let file = try BudgetFiles.exportAllowance(data)
        for (key, wrong) in [("incomeItems", J.null), ("expenseItems", [food]), ("version", "1"),
                             ("type", "backup"), ("incomeItems", [income, ["name": "a", "amount": 0]])] {
            var value = file
            value[key] = wrong
            XCTAssertThrowsError(try BudgetFiles.parseAllowance(value))
        }
        for amount in [J.null, "5", true, -1, 9_007_199_254_740_992, .double(.infinity)] {
            var value = file
            value["expenseItems"].items[0]["amount"] = amount
            XCTAssertThrowsError(try BudgetFiles.parseAllowance(value))
        }
        XCTAssertThrowsError(try BudgetFiles.parseAllowance([
            "type": "daily-routine-budget-allowance", "version": 1, "incomeItems": [], "expenseItems": [],
        ]))
        XCTAssertThrowsError(try JSONDocument.decode(Data(repeating: 32, count: 1_048_577), limit: BudgetFiles.allowanceLimit)) {
            guard case JSONFileError.overLimit = $0 else { return XCTFail("容量制限で拒否する") }
        }
    }
}

extension BudgetTests {
    func testOldSelectionCannotSilentlyPostAnotherAmountOrAnotherKindOfPayment() throws {
        var data = ledger([row("milk", amount: 200, origin: "shopping")])
        let selection = Checkout.Selection(.receipt, data: data, date: date, amount: 200)
        let reviewed = try XCTUnwrap(selection.review)
        XCTAssertThrowsError(try Checkout.applyReceipt(reviewed, amount: 300, to: &data))
        let purchaseSelection = Checkout.Selection(.purchase, data: data, date: date, amount: 200)
        let payment = try XCTUnwrap(purchaseSelection.review)
        XCTAssertThrowsError(try Checkout.applyReceipt(payment, amount: 200, to: &data))
        XCTAssertThrowsError(try Checkout.applyPurchase(before: nil, after: purchase(250), review: payment, to: &data))
    }

    func testCategoryReloadRequiresDeliberateReselectionAndPreservesDateAndAmount() throws {
        var data = ledger()
        var selection = Checkout.Selection(.receipt, data: data, date: date, amount: 498, categoryID: "food")
        data["budgetCategories"].items[0]["name"] = "変更済み"
        selection.reload(data)
        XCTAssertNil(selection.review)
        XCTAssertEqual(selection.date, date)
        XCTAssertEqual(selection.amount, 498)
        selection.categoryID = ""
        let reviewed = try XCTUnwrap(selection.review)
        try Checkout.applyReceipt(reviewed, amount: 498, to: &data)
        XCTAssertNil(data["budgetData"]["expenses"][month].items.first?.fields["categoryId"])
    }

    func testHistoricalFractionRoundTripsWithoutTruncationAndUnrepresentableNumbersFail() throws {
        var data = ledger()
        var item = foodPlan
        item["amount"] = 250.5
        data["budgetExpenseItems"] = [item]
        let parsed = try BudgetFiles.parseAllowance(BudgetFiles.exportAllowance(data))
        XCTAssertEqual(parsed.expenseItems, [item])
        XCTAssertEqual(try Allowance(data).totalVariable, Decimal(string: "250.5"))
        XCTAssertThrowsError(try BudgetMoney.read(.double(.leastNonzeroMagnitude)))
        XCTAssertEqual(BudgetMoney.yen(Decimal(498)), "498 円")
        XCTAssertEqual(BudgetMoney.yen(Decimal(1) / 2, daily: true), "1 円")
        XCTAssertEqual(BudgetMoney.yen(Decimal(9_007_199_254_740_991)), "9,007,199,254,740,991 円")
    }

    func testPurchaseNameUsesOnlyVerifiedPostedHistoryAndRevalidatesBeforeMerging() throws {
        let milk = row("milk", amount: 200, origin: "shopping")
        var data = ledger([milk])
        let posted = purchase(200, id: "buy-milk", budget: "posted")
        data["shoppingItems"] = [[
            "id": "item", "name": "牛乳", "note": "", "kind": "once", "schedule": .null, "updatedAt": 1,
            "offers": [], "purchases": [posted], "done": true,
        ]]
        let snapshot = try review(data, ["milk"])
        XCTAssertEqual(snapshot.day.names["milk"], "牛乳")
        data["shoppingItems"].items[0]["purchases"].items[0]["amount"] = 100
        XCTAssertTrue(try Checkout.day(data, date: date).names.isEmpty)
        XCTAssertThrowsError(try Checkout.applyReceipt(snapshot, amount: 200, to: &data))
    }
}

extension BudgetTests {
    func testExpenseDraftRetainsAmountWhenPickingAnotherMissingDayAndRechecksCategory() throws {
        var data = ledger()
        var draft = ExpenseDraft(date: date, data: data)
        draft.amount = "498"
        draft.categoryID = "food"
        draft.date = "2026-12-03"
        XCTAssertTrue(draft.isDirty)
        XCTAssertNil(draft.issue(today: date))
        data["budgetCategories"].items[0]["name"] = "変更済み"
        XCTAssertThrowsError(try draft.save(in: &data, today: date))
        XCTAssertEqual(data["budgetData"]["expenses"][month], [])
        draft.categoryID = ""
        let row = try draft.save(in: &data, today: date)
        XCTAssertEqual(row["date"], "2026-12-03")
        XCTAssertEqual(row["amount"], 498)
        XCTAssertNil(row.fields["categoryId"])
        draft.amount = "0"
        XCTAssertNotNil(draft.issue(today: "2026-12-03"))
        XCTAssertNil(draft.issue(today: "2026-12-04"))
    }

    func testEditingCategoryDoesNotRewriteLegacyMoneyOrRecreateDeletedCategory() throws {
        let old = row("old", amount: 498.75)
        var data = ledger([old])
        data["budgetCategories"] = [food]
        var draft = ExpenseDraft(date: date, data: data, original: old)
        XCTAssertFalse(draft.isDirty)
        draft.date = "2026-12-25"
        let updated = try draft.save(in: &data, today: date)
        XCTAssertEqual(updated["categoryId"], "old")
        XCTAssertEqual(updated["amount"], 498.75)
        XCTAssertEqual(data["budgetCategories"], [food])
        var next = ExpenseDraft(date: date, data: data, original: updated)
        next.categoryID = "food"
        let changed = try next.save(in: &data, today: date)
        XCTAssertEqual(changed["amount"], 498.75)
        XCTAssertEqual(changed["categoryId"], "food")
        XCTAssertNil(changed.fields["usedTime"])
        XCTAssertEqual(changed["date"], "2026-12-25")
    }

    @MainActor
    func testScreenOpeningDoesNotWriteAndStoreFailureLeavesBothPaymentsIntact() async throws {
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let profiles = ProfileStore(directory: directory)
        let store = try await DailyStore.open(uid: "budget-test", profiles: profiles, access: .localOnly)
        let session = SessionController(localDirectory: directory)
        store.refreshClock(try XCTUnwrap(JST.date(date)))
        XCTAssertEqual(AppLaunch.current, .testHost)
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        func display<V: View>(_ view: V, name: String, compact: Bool = false) async throws {
            let revision = store.revision
            let data = store.data
            let page = view.environment(store).environment(session).environment(AppNavigation())
                .environment(\.locale, Locale(identifier: "ja_JP"))
                .environment(\.dynamicTypeSize, compact ? .accessibility1 : .large)
                .preferredColorScheme(compact ? .dark : .light)
                .frame(width: compact ? 320 : nil, height: compact ? 720 : nil)
            window.rootViewController = UIHostingController(rootView: page)
            window.isHidden = false
            window.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(180))
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let attachment = XCTAttachment(image: image)
            attachment.name = "budget-" + name
            attachment.lifetime = .keepAlways
            add(attachment)
            XCTAssertEqual(store.revision, revision)
            XCTAssertEqual(store.data, data)
        }
        try await display(NavigationStack { BudgetView() }, name: "empty")
        XCTAssertEqual(store.revision, 0)
        var data = ledger([row("milk", amount: 200, origin: "shopping"), row("bread", amount: 300, origin: "shopping")])
        data["budgetIncomeItems"] = [income]
        data["budgetExpenseItems"] = [rent, foodPlan]
        try await store.edit { $0 = data }
        try await display(NavigationStack { BudgetView() }, name: "main")
        try await display(NavigationStack { BudgetView() }, name: "narrow", compact: true)
        try await display(NavigationStack { BudgetSummaryView() }, name: "summary")
        try await display(NavigationStack { BudgetSettings() }, name: "settings")
        try await display(NavigationStack { BudgetSettings(showCategories: true) }, name: "categories")
        try await display(ExpenseEditor(draft: ExpenseDraft(date: date, data: data)) { _ in }, name: "expense")
        var stale = data
        stale["budgetCategories"].items[0]["name"] = "旧カテゴリ"
        stale["budgetData"]["expenses"][month] = [row("previous", amount: 498, origin: "shopping")]
        var manual = ExpenseDraft(date: "2026-12-03", data: stale)
        manual.amount = "498"
        manual.categoryID = "food"
        try await display(ExpenseEditor(draft: manual) { _ in }, name: "expense-renamed")
        var pending = Checkout.Selection(.receipt, data: stale, date: date, amount: 498, categoryID: "food")
        pending.reload(store.data)
        try await display(Form { ExpenseMatches(selection: .constant(pending)) }, name: "confirm", compact: true)
        try await display(ReceiptView { _ in }, name: "receipt-local")
        var selection = Checkout.Selection(.receipt, data: data, date: date, amount: 498, categoryID: "food")
        selection.select("milk")
        selection.select("bread")
        try await display(Form { ExpenseMatches(selection: .constant(selection)) }, name: "review")
        let checked = try XCTUnwrap(selection.review)
        let revision = store.revision
        do {
            try await store.edit {
                try Checkout.applyReceipt(checked, amount: 498, to: &$0)
                throw ProfileError.writeFailed
            }
            XCTFail("保存失敗が伝わる")
        } catch ProfileError.writeFailed {}
        XCTAssertEqual(store.data, data)
        XCTAssertEqual(store.revision, revision)
        try await store.edit { try Checkout.applyReceipt(checked, amount: 498, to: &$0) }
        let reopened = try await DailyStore.open(uid: "budget-test", profiles: profiles, access: .localOnly)
        let expenses = reopened.data["budgetData"]["expenses"][month].items
        XCTAssertEqual(expenses.count, 1)
        XCTAssertEqual(expenses.first?["amount"], 498)
        XCTAssertEqual(expenses.first?["categoryId"], "food")
        XCTAssertEqual(expenses.first?["purchaseLinks"].items.count, 2)
    }
}

extension BudgetTests {
    func testRestoredDifferentPriceCannotReattachOnReeditAndDeleteExistingPayment() throws {
        for origin: J in ["shopping", "receipt"] {
            var old = row("tea", amount: 450, origin: "shopping")
            old["origin"] = origin
            old["purchaseLinks"].items[0]["purchaseId"] = "p"
            var data = ledger([old])
            let mismatched = purchase(400, budget: "posted")
            let check = try review(data, [])
            let restored = try XCTUnwrap(Checkout.applyPurchase(
                before: mismatched, after: purchase(450), review: check, to: &data
            ))
            let undo = try review(data, [])
            XCTAssertNil(undo.day.linkedExpense(restored))
            try Checkout.applyPurchase(before: restored, after: nil, review: undo, to: &data)
            XCTAssertEqual(data["budgetData"]["expenses"][month].items.map { $0["amount"] }, [450])
        }
    }

    @MainActor
    func testReceiptEditorSupportsLargeTextAndDoesNotCreateAnExpenseWhileReviewing() async throws {
        let directory = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "review-test", profiles: ProfileStore(directory: directory))
        let data = ledger([row("milk", amount: 200, origin: "shopping"), row("bread", amount: 300, origin: "shopping")])
        try await store.edit { $0 = data }
        let image = UIGraphicsImageRenderer(size: CGSize(width: 60, height: 96)).jpegData(withCompressionQuality: 0.7) { context in
            UIColor.white.setFill()
            context.fill(CGRect(x: 0, y: 0, width: 60, height: 96))
            "498".draw(at: CGPoint(x: 8, y: 58), withAttributes: [.foregroundColor: UIColor.black])
        }
        let capture = ReceiptCapture(draft: ReceiptDraft(date: date, amount: "498", categoryID: "food"), jpeg: image)
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        for large in [false, true] {
            let page = ReceiptEditor(capture: capture, data: data) { _ in XCTFail("確認前に保存しない") }
                .environment(store)
                .environment(\.locale, Locale(identifier: "ja_JP"))
                .environment(\.dynamicTypeSize, large ? .accessibility2 : .large)
                .frame(width: large ? 320 : nil, height: large ? 720 : nil)
            window.rootViewController = UIHostingController(rootView: page)
            window.isHidden = false
            window.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(180))
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let screenshot = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let attachment = XCTAttachment(image: screenshot)
            attachment.name = "budget-" + (large ? "receipt-large" : "receipt")
            attachment.lifetime = .keepAlways
            add(attachment)
            XCTAssertEqual(store.data, data)
            XCTAssertEqual(store.revision, 1)
        }
    }
}

extension BudgetTests {
    func testRenamedCategoryDoesNotTurnExplicitSeparatePaymentIntoAutomaticMerge() throws {
        var data = ledger([row("same", amount: 498, origin: "shopping")])
        var selection = Checkout.Selection(.receipt, data: data, date: date, amount: 498, categoryID: "food")
        selection.select(nil)
        XCTAssertEqual(selection.review?.ids, [])
        data["budgetCategories"].items[0]["name"] = "外食"
        selection.reload(data)
        XCTAssertNil(selection.review)
        selection.categoryID = "food"
        XCTAssertEqual(selection.review?.ids, [])
        XCTAssertFalse(selection.automatic)
        let choice = try XCTUnwrap(selection.review)
        try Checkout.applyReceipt(choice, amount: 498, to: &data)
        XCTAssertEqual(data["budgetData"]["expenses"][month].items.count, 2)
    }

    func testMalformedLedgerBlocksPaymentButAllowsRecordingAnUnpricedPurchase() throws {
        var data = ledger()
        data["budgetData"]["expenses"]["2026-11"] = "broken"
        let before = data
        let pending = try Checkout.applyPurchase(before: nil, after: purchase(.null), review: nil, to: &data)
        XCTAssertEqual(pending?["budget"], "pending")
        let selection = Checkout.Selection(.purchase, data: data, date: date, amount: 500)
        XCTAssertNil(selection.review)
        XCTAssertThrowsError(try Checkout.applyPurchase(before: pending, after: purchase(500), review: nil, to: &data))
        XCTAssertThrowsError(try Expenses.add(date: date, amount: 10, to: &data, today: date))
        XCTAssertEqual(data, before)
    }
}

extension BudgetTests {
    func testReceiptCannotRetryAfterSameAmountReplacementWithoutExplicitReview() throws {
        var data = ledger([row("a", amount: 498, origin: "shopping")])
        var selection = Checkout.Selection(.receipt, data: data, date: date, amount: 498, categoryID: "food")
        let submitted = try XCTUnwrap(selection.review)
        XCTAssertEqual(submitted.ids, ["a"])
        let replacement = row("b", amount: 498, origin: "shopping")
        data["budgetData"]["expenses"][month] = [replacement]
        XCTAssertThrowsError(try Checkout.applyReceipt(submitted, amount: 498, to: &data)) {
            XCTAssertEqual($0 as? BudgetError, .changed)
        }
        selection.reload(data)
        XCTAssertNil(selection.review)
        selection.change(date: date, amount: nil)
        selection.change(date: date, amount: 498)
        XCTAssertNil(selection.review)
        XCTAssertEqual(data["budgetData"]["expenses"][month], [replacement])
        selection.confirmLatest(data)
        let checked = try XCTUnwrap(selection.review)
        XCTAssertEqual(checked.ids, ["b"])
        try Checkout.applyReceipt(checked, amount: 498, to: &data)
        let rows = data["budgetData"]["expenses"][month].items
        XCTAssertEqual(rows.map { $0["id"] }, ["b"])
        XCTAssertEqual(rows.first?["origin"], "receipt")
    }

    func testChangedCategoryAndPaymentStillNeedExplicitReviewAfterReselection() throws {
        var data = ledger([row("a", amount: 498, origin: "shopping")])
        var selection = Checkout.Selection(.receipt, data: data, date: date, amount: 498, categoryID: "food")
        let submitted = try XCTUnwrap(selection.review)
        let replacement = row("b", amount: 498, origin: "shopping")
        data["budgetData"]["expenses"][month] = [replacement]
        data["budgetCategories"].items[0]["name"] = "外食"
        XCTAssertThrowsError(try Checkout.applyReceipt(submitted, amount: 498, to: &data))
        selection.reload(data)
        XCTAssertNil(selection.categoryID)
        XCTAssertEqual(selection.categories[0]["name"], "外食")
        selection.categoryID = "food"
        XCTAssertNil(selection.review)
        XCTAssertEqual(data["budgetData"]["expenses"][month], [replacement])
        selection.confirmLatest(data)
        let checked = try XCTUnwrap(selection.review)
        XCTAssertEqual(checked.ids, ["b"])
        XCTAssertEqual(checked.categoryID, "food")
        try Checkout.applyReceipt(checked, amount: 498, to: &data)
        XCTAssertEqual(data["budgetData"]["expenses"][month].items.first?["categoryId"], "food")
    }

    func testReplacedCandidateCannotOverwriteExplicitSeparatePayment() throws {
        var data = ledger([row("a", amount: 498, origin: "shopping")])
        var selection = Checkout.Selection(.receipt, data: data, date: date, amount: 498)
        selection.select(nil)
        let submitted = try XCTUnwrap(selection.review)
        XCTAssertEqual(submitted.ids, [])
        data["budgetData"]["expenses"][month] = [row("b", amount: 498, origin: "shopping")]
        XCTAssertThrowsError(try Checkout.applyReceipt(submitted, amount: 498, to: &data))
        selection.reload(data)
        XCTAssertNil(selection.review)
        XCTAssertFalse(selection.automatic)
        selection.confirmLatest(data)
        let checked = try XCTUnwrap(selection.review)
        XCTAssertEqual(checked.ids, [])
        try Checkout.applyReceipt(checked, amount: 498, to: &data)
        XCTAssertEqual(data["budgetData"]["expenses"][month].items.map { $0["origin"] }, ["shopping", "receipt"])
    }

    func testManualAndEditedExpenseCanReselectRenamedCategoryWithoutLosingInput() throws {
        var existing = row("a", amount: 298, origin: "manual")
        existing["categoryId"] = "food"
        for original: J? in [nil, existing] {
            var data = ledger(original.map { [$0] } ?? [])
            var draft = ExpenseDraft(date: date, data: data, original: original)
            draft.date = "2026-12-03"
            draft.amount = "498"
            draft.categoryID = "food"
            data["budgetCategories"].items[0]["name"] = "外食"
            let before = data
            XCTAssertThrowsError(try draft.save(in: &data, today: date)) {
                XCTAssertEqual($0 as? BudgetError, .category)
            }
            XCTAssertEqual(data, before)
            XCTAssertNil(draft.categoryID)
            XCTAssertEqual(draft.categories[0]["name"], "外食")
            XCTAssertEqual(draft.amount, "498")
            XCTAssertEqual(draft.date, "2026-12-03")
            XCTAssertNotNil(draft.issue(today: date))
            XCTAssertThrowsError(try draft.save(in: &data, today: date))
            draft.categoryID = "food"
            XCTAssertNil(draft.issue(today: date))
            let saved = try draft.save(in: &data, today: date)
            XCTAssertEqual(saved["date"], "2026-12-03")
            XCTAssertEqual(saved["amount"], 498)
            XCTAssertEqual(saved["categoryId"], "food")
            XCTAssertEqual(data["budgetData"]["expenses"][month].items, [saved])
        }
    }
}

extension BudgetTests {
    func testPurchaseConfirmationUsesLatestCandidateAfterRepeatedChanges() throws {
        var data = ledger([row("a", amount: 498, origin: "receipt")])
        var selection = Checkout.Selection(.purchase, data: data, date: date, amount: 498)
        let checked = try XCTUnwrap(selection.review)
        XCTAssertEqual(checked.ids, ["a"])
        data["budgetData"]["expenses"][month] = [row("b", amount: 498, origin: "receipt")]
        XCTAssertThrowsError(try Checkout.applyPurchase(before: nil, after: purchase(498), review: checked, to: &data))
        selection.reload(data)
        selection.select(nil)
        selection.reload(data)
        XCTAssertTrue(selection.needsConfirmation)
        XCTAssertNil(selection.review)
        data["budgetData"]["expenses"][month] = [row("c", amount: 498, origin: "receipt")]
        selection.confirmLatest(data)
        XCTAssertFalse(selection.needsConfirmation)
        XCTAssertEqual(selection.review?.ids, ["c"])
        let posted = try Checkout.applyPurchase(before: nil, after: purchase(498), review: selection.review, to: &data)
        XCTAssertEqual(posted?["budget"], "posted")
        XCTAssertEqual(data["budgetData"]["expenses"][month].items.map { $0["id"] }, ["c"])
    }

    func testExpenseDraftRefreshKeepsUnchangedSelectionAndRequiresChoiceAfterRemoval() throws {
        var data = ledger()
        var draft = ExpenseDraft(date: date, data: data)
        draft.amount = "498"
        draft.categoryID = "food"
        data["budgetCategories"].items[1]["name"] = "その他"
        draft.refreshCategories(from: data)
        XCTAssertEqual(draft.categoryID, "food")
        XCTAssertEqual(draft.categories[1]["name"], "その他")
        data["budgetCategories"].items.removeFirst()
        draft.refreshCategories(from: data)
        XCTAssertNil(draft.categoryID)
        XCTAssertNotNil(draft.issue(today: date))
        draft.categoryID = ""
        let saved = try draft.save(in: &data, today: date)
        XCTAssertNil(saved.fields["categoryId"])
        XCTAssertEqual(saved["amount"], 498)
        XCTAssertEqual(saved["date"].string, date)
    }
}
