import SwiftUI
import XCTest
@testable import DailyRoutine

final class TodoTests: XCTestCase {
    private let at = "2026-12-28T23:58:04.123Z"
    private let categories: [J] = [
        ["id": "work", "name": "仕事", "color": "bg-red-50"],
        ["id": "home", "name": "家"],
    ]

    private func item(_ id: String, _ depth: Int = 0, done: Bool = false, category: String? = nil) -> J {
        var row: J = ["id": .string(id), "title": .string(id), "isCompleted": .bool(done),
                      "createdAt": .string(at), "unknown": ["value": 1]]
        if depth != 0 { row["indent"] = .int(depth) }
        if let category { row["categoryId"] = .string(category) }
        return row
    }

    private func list(_ rows: [J], id: String = "main", hideCompleted: Bool = false) -> J {
        ["id": .string(id), "title": .string(id), "items": .array(rows), "hideCompleted": .bool(hideCompleted),
         "future": ["kept": true]]
    }

    private func payload(_ lists: [J]) -> J {
        var data = Payload.empty
        data["todoLists"] = .array(lists)
        data["todoCategories"] = .array(categories)
        return data
    }

    private func ids(_ items: [J]) -> [String] { items.map { $0["id"].string ?? "?" } }

    func testMoveIncludesBothFamiliesForwardAndBack() throws {
        let rows = [item("a"), item("childA", 1), item("b"), item("childB", 1)]
        let outline = try TodoOutline(list: list(rows))
        let moved = try outline.moving(from: "a", to: "b")
        XCTAssertEqual(ids(moved), ["b", "childB", "a", "childA"])
        XCTAssertEqual(try TodoOutline(list: list(moved)).moving(from: "a", to: "b"), rows)
        for (source, target) in [("a", "childA"), ("childB", "a"), ("a", "childB"), ("a", "a"), ("gone", "b")] {
            XCTAssertFalse(outline.canMove(from: source, to: target))
            XCTAssertThrowsError(try outline.moving(from: source, to: target))
        }
    }

    func testMovingFilteredBlocksUsesStoredIDsAndKeepsHiddenDescendants() throws {
        let rows = [item("a", category: "gone"), item("a1", 1), item("a2", 2, done: true),
                    item("work", category: "work"), item("done", done: true), item("b"), item("b1", 2)]
        let outline = try TodoOutline(list: list(rows, hideCompleted: true), categories: categories, collapsed: ["a"])
        XCTAssertEqual(ids(outline.visible), ["a", "work", "b", "b1"])
        XCTAssertEqual(ids(outline.ordered), ["work", "a", "b", "b1"])
        XCTAssertFalse(outline.canMove(from: "a", to: "work"))
        XCTAssertFalse(outline.canMove(from: "a", to: "done"))
        XCTAssertEqual(ids(try outline.moving(from: "a", to: "b")), ["work", "done", "b", "b1", "a", "a1", "a2"])
    }

    func testCompletedHiddenParentIgnoresCollapseAndDoesNotDonateChildren() throws {
        let rows = [item("a"), item("done", done: true), item("child", 1), item("next")]
        let outline = try TodoOutline(list: list(rows, hideCompleted: true), collapsed: ["done", "a"])
        XCTAssertEqual(ids(outline.visible), ["a", "child", "next"])
        XCTAssertFalse(outline.canInsert(below: "done"))
        XCTAssertFalse(outline.canMove(from: "child", to: "a"))
        let result = try outline.adding(title: "  新規　", id: "new", at: at, below: "a")
        XCTAssertEqual(ids(result), ["a", "new", "done", "child", "next"])
        XCTAssertEqual(result[1], ["id": "new", "title": "新規", "createdAt": .string(at), "isCompleted": false])
    }

    func testVisibleGrandchildUsesNextDepthAndCategoryWhileClosedFamilyKeepsAllDescendants() throws {
        var source = list([item("a", category: "work"), item("child", 2, done: true), item("grand", 3),
                           item("b")], hideCompleted: true)
        source["defaultItemBgColor"] = "bg-green-50"
        source["items"].items[0]["bgColor"] = "bg-pink-50"
        let outline = try TodoOutline(list: source, categories: categories)
        let rows = try outline.adding(title: "新規", id: "n", at: at, below: "a")
        XCTAssertEqual(ids(rows), ["a", "n", "child", "grand", "b"])
        XCTAssertEqual(rows[1]["indent"], 2)
        XCTAssertEqual(rows[1]["categoryId"], "work")
        XCTAssertEqual(rows[1]["bgColor"], "bg-green-50")
        let closed = try TodoOutline(list: source, categories: categories, collapsed: ["a"])
        let after = try closed.adding(title: "後", id: "new", at: at, below: "a")
        XCTAssertEqual(ids(after), ["a", "child", "grand", "new", "b"])
        XCTAssertNil(after[3].fields["indent"])
        XCTAssertEqual(after[3]["categoryId"], "work")
        XCTAssertThrowsError(try closed.adding(title: "隠れた子", id: "d", at: at, below: "grand"))
    }

    func testInsertionRejectsCompletedRootButAllowsCompletedChildAndChecksIDs() throws {
        let outline = try TodoOutline(list: list([item("done", done: true), item("child", 1, done: true)]))
        XCTAssertFalse(outline.canInsert(below: "done"))
        XCTAssertTrue(outline.canInsert(below: "child"))
        let rows = try outline.adding(title: "次", id: "n", at: at, below: "child")
        XCTAssertEqual(rows[2]["indent"], 1)
        for badID in ["done", "missing"] {
            XCTAssertThrowsError(try outline.adding(title: "次", id: "n", at: at, below: badID))
        }
        XCTAssertThrowsError(try outline.adding(title: "次", id: "done", at: at))
        XCTAssertThrowsError(try outline.adding(title: "　 ", id: "n", at: at))
    }

    func testOrderGroupsWholeFamiliesAndProgressCountsEveryRow() throws {
        let rows = [item("unknown", category: "gone"), item("done", done: true, category: "work"),
                    item("home", category: "home"), item("work", category: "work"),
                    item("child", 1, done: true, category: "home"), item("other", category: "work")]
        let outline = try TodoOutline(list: list(rows), categories: categories)
        XCTAssertEqual(ids(outline.ordered), ["work", "child", "other", "home", "unknown", "done"])
        XCTAssertEqual(outline.progress.completed, 2)
        XCTAssertEqual(outline.progress.total, 6)
        XCTAssertEqual(outline.progress.percent, 33)
        XCTAssertEqual(try TodoOutline(list: list([])).progress.percent, 0)
        let reversed = try TodoOutline(list: list(rows), categories: categories.reversed(), collapsed: ["work"])
        XCTAssertEqual(ids(reversed.ordered), ["home", "work", "other", "unknown", "done"])
        XCTAssertEqual(reversed.progress.completed, 2)
    }
}

extension TodoTests {
    func testMalformedInputCannotBeMistakenForEmptyOrReplaceUnknownValues() throws {
        let base = list([item("x")])
        for (field, value) in [("items", J.string("bad")), ("items", [item("x"), item("x")]),
                               ("id", "management"), ("id", "　"), ("isHidden", "false"),
                               ("hideCompleted", 1), ("defaultItemBgColor", ["red"])] {
            var broken = base
            broken[field] = value
            XCTAssertThrowsError(try TodoOutline(list: broken), "\(field): \(value)")
        }
        for (field, value) in [("indent", J.int(4)), ("indent", -1), ("indent", 1.5), ("isCompleted", "yes"),
                               ("categoryId", 4), ("bgColor", false), ("id", " "), ("title", .null)] {
            var badRow = item("x")
            badRow[field] = value
            XCTAssertThrowsError(try TodoOutline(list: list([badRow])), "\(field): \(value)")
        }
        XCTAssertThrowsError(try TodoOutline(list: base, categories: categories + categories))
        let outline = try TodoOutline(list: base)
        XCTAssertThrowsError(try outline.adding(title: "項目", id: " x ", at: at))
    }

    func testFirstAndLastInsertionKeepExistingRowsAndFallbackColor() throws {
        var existing = item("row", category: "work")
        existing["bgColor"] = "bg-blue-50"
        var base = list([existing])
        base["addItemPosition"] = "first"
        let first = try TodoOutline(list: base, categories: categories)
        XCTAssertEqual(first.color(of: existing), "bg-red-50")
        XCTAssertEqual(ids(try first.adding(title: "先頭", id: "new", at: at)), ["new", "row"])
        base["addItemPosition"] = "last"
        let last = try TodoOutline(list: base)
        XCTAssertEqual(last.color(of: existing), "bg-blue-50")
        let added = try last.adding(title: "末尾", id: "new", at: at)
        XCTAssertEqual(ids(added), ["row", "new"])
        XCTAssertEqual(added.first, existing)
    }
}

extension TodoTests {
    func testCancelCutAndRejectDescendantThenPasteOnceInSourceOrder() throws {
        let source = list([item("a"), item("c", 1), item("g", 2, done: true), item("keep", 1), item("b")])
        var data = payload([source])
        let cut = try TodoCut(source: source, selected: ["g", "c"])
        XCTAssertFalse(cut.canPaste(below: "g", in: source))
        XCTAssertFalse(try TodoCut(source: source, selected: ["a"]).canPaste(below: "keep", in: source))
        XCTAssertEqual(data["todoLists"], [source], "切り取り確認中は記録を変更しない")
        XCTAssertThrowsError(try cut.paste(into: "main", in: &data, at: at, below: "g"))
        XCTAssertEqual(data["todoLists"], [source])
        try cut.paste(into: "main", in: &data, at: at)
        let rows = data["todoLists"].items[0]["items"].items
        XCTAssertEqual(ids(rows), ["a", "keep", "b", "c", "g"])
        XCTAssertEqual(rows.map { $0["indent"].int ?? 0 }, [0, 1, 0, 0, 1])
        XCTAssertEqual(rows.last?["isCompleted"], true)
        XCTAssertEqual(rows.last?["unknown"], ["value": 1])
        let saved = data
        XCTAssertThrowsError(try cut.paste(into: "main", in: &data, at: at))
        XCTAssertEqual(data, saved)
    }

    func testCrossListCutIsAtomicEvenWithHiddenDestinationAndRejectsStaleOrDuplicateIDs() throws {
        var source = list([item("a"), item("c", 1), item("g", 3), item("last")])
        source["isHidden"] = true
        var target = list([item("b"), item("b1", 1)], id: "t")
        target["isHidden"] = true
        let cut = try TodoCut(source: source, selected: ["g", "c"])
        XCTAssertThrowsError(try TodoCut(source: source, selected: []))
        XCTAssertThrowsError(try TodoCut(source: source, selected: ["stale"]))
        for other in [list([item("g")], id: "t"), list([], id: "missing")] {
            var data = payload([source, other])
            let original = data
            XCTAssertThrowsError(try cut.paste(into: "t", in: &data, at: at))
            XCTAssertEqual(data, original)
        }
        var data = payload([source, target])
        try cut.paste(into: "t", in: &data, at: at)
        let lists = data["todoLists"].items
        XCTAssertEqual(ids(lists[0]["items"].items), ["a", "last"])
        XCTAssertEqual(ids(lists[1]["items"].items), ["b", "b1", "c", "g"])
        XCTAssertEqual(lists[1]["items"].items.map { $0["indent"].int ?? 0 }, [0, 1, 0, 2])
        XCTAssertTrue(lists.allSatisfy { $0["isHidden"] == true && $0["updatedAt"] == .string(at) })
        XCTAssertEqual(lists[1]["future"], ["kept": true])
    }

    func testPasteAfterAnAnchorDoesNotStealItsDescendantsOrExceedMaximumDepth() throws {
        let source = list([item("a"), item("c", 1), item("g", 3)])
        let target = list([item("b"), item("b1", 1), item("b2", 2), item("d")], id: "t")
        let cut = try TodoCut(source: source, selected: ["g", "c"])
        var data = payload([source, target])
        XCTAssertFalse(cut.canPaste(below: "b2", in: target))
        try cut.paste(into: "t", in: &data, at: at, below: "b")
        XCTAssertEqual(ids(data["todoLists"].items[1]["items"].items), ["b", "b1", "b2", "c", "g", "d"])
    }
}

extension TodoTests {
    func testMenuSlotsRespectLegacyAnchorHiddenAndUnknownIDsWithoutRewritingCreationOrder() throws {
        var hidden = list([], id: "b")
        hidden["isHidden"] = true
        var data = payload([list([], id: "a"), hidden, list([], id: "c")])
        data["settings"]["menuOrder"] = ["journal", "todo-lists", "future", "budget", "todo-list-gone", "future"]
        var todos = try TodoLists(data)
        try todos.moveList(from: "c", to: "a")
        XCTAssertEqual(ids(todos.orderedLists), ["c", "a", "b"])
        XCTAssertEqual(ids(todos.menuLists), ["c", "a"])
        XCTAssertEqual(ids(todos.lists), ["a", "b", "c"])
        XCTAssertEqual(Array(todos.fullMenuOrder.prefix(7)), ["journal", "todo-list-c", "todo-list-a", "todo-list-b",
                                                             "future", "budget", "todo-list-gone"])
        XCTAssertFalse(todos.fullMenuOrder.contains("todo-lists"))
        XCTAssertEqual(todos.fullMenuOrder.filter { $0 == "future" }.count, 1)
        try todos.moveList(from: "c", to: "b")
        XCTAssertEqual(ids(todos.orderedLists), ["a", "b", "c"])
        try todos.createList(title: "新規", id: "new", at: at)
        XCTAssertEqual(ids(todos.menuLists), ["a", "c", "new"])
    }

    func testMenuOrderWithNoPreferenceUsesAllWebSlotsAndKeepsSettings() throws {
        var data = payload([list([], id: "a"), list([], id: "b")])
        data["settings"]["future"] = ["keep": true]
        var todos = try TodoLists(data)
        try todos.moveList(from: "b", to: "a")
        XCTAssertEqual(todos.fullMenuOrder, [
            "journal", "weekly-log", "weight-tracker", "workout-tracker", "pomodoro", "worktracker", "meal",
            "budget", "shopping-list", "weather", "calendar", "statistics", "preset", "todo-list-b", "todo-list-a",
            "todo-list-management", "sync-management", "bug-report", "test-matrix",
        ])
        try todos.write(to: &data)
        XCTAssertEqual(data["settings"]["future"], ["keep": true])
        XCTAssertEqual(data["settings"]["menuOrder"].items.compactMap(\.string), todos.fullMenuOrder)
    }

    func testListLifecycleAndDuplicationPreserveSettingsAndRegenerateAllIDs() throws {
        var todos = try TodoLists(Payload.empty)
        XCTAssertThrowsError(try todos.createList(title: "　", id: "a", at: at))
        XCTAssertThrowsError(try todos.createList(title: "予約済み", id: "management", at: at))
        try todos.createList(title: " 週末 ", id: "a", at: at)
        XCTAssertThrowsError(try todos.createList(title: "重複", id: "a", at: at))
        XCTAssertEqual(todos.lists[0], ["title": "週末", "id": "a", "items": [], "createdAt": .string(at),
                                        "updatedAt": .string(at)])
        try todos.update("a", at: at) { row in
            row["future"] = 1
            row["items"] = [item("p", done: true), item("c", 1)]
        }
        try todos.configure("a", title: " 休日 ", position: "first", color: "bg-yellow-50",
                            hideCompleted: true, hidden: true, at: "updated")
        let source = try todos.list("a")
        XCTAssertEqual(source["title"], "休日")
        XCTAssertEqual(source["updatedAt"], "updated")
        XCTAssertEqual(source["future"], 1)
        XCTAssertEqual(source["addItemPosition"], "first")
        XCTAssertEqual(source["defaultItemBgColor"], "bg-yellow-50")
        XCTAssertEqual(source["isHidden"], true)
        XCTAssertEqual(source["hideCompleted"], true)
        XCTAssertThrowsError(try todos.duplicate("a", title: "複製", at: at, nextID: { "a" }))
        XCTAssertEqual(todos.lists, [source])
        try todos.duplicate("a", title: "複製", at: at)
        let copy = try XCTUnwrap(todos.lists.last)
        XCTAssertNotEqual(copy["id"], "a")
        XCTAssertTrue(Set(ids(copy["items"].items)).isDisjoint(with: ["p", "c"]))
        XCTAssertEqual(copy["items"].items[1]["indent"], 1)
        XCTAssertEqual(copy["items"].items[0]["isCompleted"], true)
        XCTAssertEqual(copy["defaultItemBgColor"], "bg-yellow-50")
        XCTAssertEqual(copy["future"], 1)
        try todos.deleteList("a")
        XCTAssertEqual(todos.lists, [copy])
    }

    func testCategoryReorderRenameAndDeletePreserveUnknownAttributesAndDanglingReferences() throws {
        let original = list([item("a", category: "work")])
        var data = payload([original])
        data["todoCategories"].items[0]["old"] = "future"
        var todos = try TodoLists(data)
        try todos.createCategory(name: " 雑用 ", color: nil, id: "other", at: at)
        XCTAssertThrowsError(try todos.createCategory(name: "雑用", color: nil, id: "other", at: at))
        try todos.moveCategory(from: "other", to: "work")
        XCTAssertEqual(ids(todos.categories), ["other", "work", "home"])
        try todos.editCategory("work", name: " 業務 ", color: nil)
        XCTAssertEqual(todos.categories[1], ["id": "work", "name": "業務", "old": "future"])
        try todos.deleteCategory("work")
        XCTAssertEqual(todos.lists, [original])
        XCTAssertEqual(ids(todos.categories), ["other", "home"])
        XCTAssertThrowsError(try todos.editCategory("work", name: "消失", color: nil))
    }

    func testDetailChangesKeepOtherPropertiesAndBulkIncludesHiddenRows() throws {
        let original = list([item("a"), item("b", 1, done: true)], hideCompleted: true)
        var todos = try TodoLists(payload([original]))
        try todos.setColor(in: "main", color: "bg-blue-50", at: at)
        let colored = try todos.list("main")
        XCTAssertEqual(colored["defaultItemBgColor"], "bg-blue-50")
        XCTAssertEqual(colored["items"].items.map { $0["bgColor"] }, ["bg-blue-50", "bg-blue-50"])
        try todos.setColor(in: "main", color: nil, selected: ["a"], at: at)
        XCTAssertNil(try todos.list("main")["items"].items[0].fields["bgColor"])
        XCTAssertEqual(try todos.list("main")["defaultItemBgColor"], "bg-blue-50")
        try todos.editItem(in: "main", id: "a", title: " 改訂 ", categoryID: "work", color: "bg-green-50", at: at)
        try todos.toggle(in: "main", id: "a", at: at)
        let updated = try todos.list("main")["items"].items[0]
        XCTAssertEqual(updated["isCompleted"], true)
        XCTAssertEqual(updated["title"], "改訂")
        XCTAssertEqual(updated["categoryId"], "work")
        XCTAssertEqual(updated["bgColor"], "bg-green-50")
        XCTAssertEqual(updated["unknown"], ["value": 1])
        try todos.deleteItem(in: "main", id: "a", at: at)
        XCTAssertEqual(ids(try todos.list("main")["items"].items), ["b"])
        XCTAssertThrowsError(try todos.toggle(in: "main", id: "a", at: at))
    }

    func testHierarchyUsesRawPreviousAndClampsDepthEvenWithFoldedRows() throws {
        var todos = try TodoLists(payload([list([item("a"), item("b", done: true), item("c"), item("d"), item("e")])]))
        for (id, changes) in [("b", 1), ("c", 2), ("d", 3), ("e", 3)] {
            for _ in 0..<changes { try todos.shift(in: "main", id: id, by: 1, at: at) }
        }
        XCTAssertEqual(try todos.list("main")["items"].items.map { $0["indent"].int ?? 0 }, [0, 1, 2, 3, 3])
        XCTAssertThrowsError(try todos.shift(in: "main", id: "e", by: 1, at: at))
        XCTAssertThrowsError(try todos.shift(in: "main", id: "a", by: 1, at: at))
        XCTAssertThrowsError(try todos.shift(in: "main", id: "b", by: -2, at: at))
        try todos.shift(in: "main", id: "b", by: -1, at: at)
        XCTAssertEqual(try todos.list("main")["items"].items[1]["indent"], 0)
    }
}

extension TodoTests {
    @MainActor
    private func temporaryStore(_ data: J) async throws -> (DailyStore, ProfileStore) {
        XCTAssertEqual(AppLaunch.current, .testHost)
        let dir = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        addTeardownBlock { try? FileManager.default.removeItem(at: dir) }
        let profiles = ProfileStore(directory: dir)
        let store = try await DailyStore.open(uid: "todo-test", profiles: profiles)
        try await store.edit { $0 = data }
        return (store, profiles)
    }

    @MainActor
    func testUndoPasteKeepsUnrelatedChangesAndRedoRejectsModifiedSource() async throws {
        let source = list([item("a"), item("child", 1), item("b")])
        let data = payload([source, list([], id: "dest"), list([], id: "other")])
        let (store, _) = try await temporaryStore(data)
        let history = TodoHistory()
        let original = try TodoLists(store.data)
        let cut = try TodoCut(source: source, selected: ["child"])
        try await history.save(store, expected: original) { todos, at in
            try todos.paste(cut, into: "dest", at: at)
        }
        XCTAssertEqual(ids(store.data["todoLists"].items[1]["items"].items), ["child"])
        try await store.edit { $0["todoLists"].items[2]["title"] = "別端末" }
        try await history.undo(store)
        XCTAssertEqual(store.data["todoLists"].items[0], source)
        XCTAssertEqual(store.data["todoLists"].items[1]["items"], [])
        XCTAssertEqual(store.data["todoLists"].items[2]["title"], "別端末")
        try await store.edit { $0["todoLists"].items[0]["future"] = "changed" }
        let changed = store.data
        do { try await history.redo(store); XCTFail("競合した操作をやり直した") } catch {}
        XCTAssertTrue(history.canRedo)
        XCTAssertEqual(store.data, changed)
        do {
            try await history.save(store, expected: original) { try $0.toggle(in: "main", id: "b", at: $1) }
            XCTFail("古いフォームで上書きした")
        } catch {}
        XCTAssertEqual(store.data, changed)
    }

    @MainActor
    func testUndoHistoryLimitAndRedoBranchWithNoOp() async throws {
        let (store, _) = try await temporaryStore(payload([list([item("a")])]))
        let history = TodoHistory()
        for n in 1...51 {
            try await history.save(store, expected: TodoLists(store.data)) { todos, at in
                try todos.update("main", at: at) { $0["title"] = .string(String(n)) }
            }
        }
        for _ in 0..<50 { try await history.undo(store) }
        XCTAssertEqual(store.data["todoLists"].items[0]["title"], "1")
        XCTAssertFalse(history.canUndo)
        try await history.redo(store)
        XCTAssertEqual(store.data["todoLists"].items[0]["title"], "2")
        let revision = store.revision
        try await history.save(store, expected: TodoLists(store.data)) { _, _ in }
        XCTAssertEqual(store.revision, revision)
        XCTAssertTrue(history.canRedo)
        try await history.save(store, expected: TodoLists(store.data)) { try $0.toggle(in: "main", id: "a", at: $1) }
        XCTAssertFalse(history.canRedo)
    }

    @MainActor
    func testFailedDiskWriteDoesNotConsumeUndoOrCreateHistoryAndOldSessionCannotReplay() async throws {
        let data = payload([list([item("a")])])
        let (store, profiles) = try await temporaryStore(data)
        let history = TodoHistory()
        try await history.save(store, expected: TodoLists(store.data)) { try $0.toggle(in: "main", id: "a", at: $1) }
        let other = try await DailyStore.open(uid: "todo-test", profiles: profiles)
        do { try await history.undo(other); XCTFail("別セッションへ変更を反映した") } catch {}
        try await other.edit { $0["settings"]["theme"] = "dark" }
        do { try await history.undo(store); XCTFail("ファイル競合を無視した") } catch {}
        XCTAssertTrue(history.canUndo)
        XCTAssertFalse(history.canRedo)
        let otherHistory = TodoHistory()
        do {
            try await otherHistory.save(store, expected: TodoLists(store.data)) { todos, _ in try todos.deleteList("main") }
            XCTFail("保存失敗を無視した")
        } catch {}
        XCTAssertFalse(otherHistory.canUndo)
        XCTAssertEqual(try TodoLists(store.data).list("main")["items"].items.first?["isCompleted"], true)
        let reopened = try await DailyStore.open(uid: "todo-test", profiles: profiles)
        XCTAssertEqual(reopened.data, other.data)
    }

    @MainActor
    func testManagementUndoRedoPreservesMenuSlotsAndCreatedIDs() async throws {
        let data = payload([list([], id: "a"), list([], id: "b")])
        let (store, _) = try await temporaryStore(data)
        let history = TodoHistory()
        try await history.save(store, expected: TodoLists(store.data)) { todos, _ in
            try todos.moveList(from: "a", to: "b")
        }
        try await history.save(store, expected: TodoLists(store.data)) { todos, at in
            try todos.duplicate("b", title: "複製", at: at)
        }
        let after = store.data
        try await history.undo(store)
        try await history.undo(store)
        XCTAssertEqual(store.data, data)
        try await history.redo(store)
        try await history.redo(store)
        XCTAssertEqual(store.data, after)
    }
}

extension TodoTests {
    @MainActor
    func testDeletingFirstParentThenMovingOrphanEitherWayRequiresHierarchyRepairBeforeCommit() async throws {
        let data = payload([list([item("a"), item("b", 1), item("b1", 2), item("c"), item("c1", 1)])])
        let (store, _) = try await temporaryStore(data)
        let history = TodoHistory()
        try await history.save(store, expected: TodoLists(store.data)) { todos, at in
            try todos.deleteItem(in: "main", id: "a", at: at)
        }
        let original = store.data
        let revision = store.revision
        let base = try TodoLists(original)
        let arrangement = TodoArrangement.items("main", collapsed: ["b", "c"])
        let rows = try XCTUnwrap(arrangement.groups(base).first?.rows)
        XCTAssertEqual(ids(rows), ["b", "c"])
        for (from, destination) in [(0, 2), (1, 0)] {
            let move = try XCTUnwrap(TodoMove(rows: rows, offsets: [from], destination: destination))
            var draft = base
            XCTAssertThrowsError(try arrangement.move(move, in: &draft, at: at)) { error in
                XCTAssertTrue(error.localizedDescription.contains("階層を編集"))
            }
            XCTAssertTrue(draft == base, "拒否した並べ替えで下書きを変更した")
            do {
                try await history.save(store, expected: base) { todos, at in
                    try arrangement.move(move, in: &todos, at: at)
                }
                XCTFail("孤立した親を別の親に結合した")
            } catch {
                XCTAssertTrue(error.localizedDescription.contains("階層を編集"))
            }
            XCTAssertEqual(store.revision, revision)
            XCTAssertTrue(store.data == original)
        }
        try await history.undo(store)
        XCTAssertTrue(store.data == data, "拒否した操作は取り消し履歴に加えない")
    }

    func testRepairedOrphanAndFoldedChildrenCanMoveRoundTrip() throws {
        var todos = try TodoLists(payload([list([item("a"), item("b", 1), item("b1", 2), item("c"), item("c1", 1)])]))
        try todos.deleteItem(in: "main", id: "a", at: at)
        try todos.shift(in: "main", id: "b", by: -1, at: at)
        try todos.shift(in: "main", id: "b1", by: -1, at: at)
        let original = try todos.list("main")["items"]
        let arrangement = TodoArrangement.items("main", collapsed: ["b", "c"])
        let first = try XCTUnwrap(arrangement.groups(todos).first?.rows)
        let down = try XCTUnwrap(TodoMove(rows: first, offsets: [0], destination: 2))
        try arrangement.move(down, in: &todos, at: at)
        XCTAssertEqual(ids(try todos.list("main")["items"].items), ["c", "c1", "b", "b1"])
        let second = try XCTUnwrap(arrangement.groups(todos).first?.rows)
        XCTAssertEqual(ids(second), ["c", "b"])
        let up = try XCTUnwrap(TodoMove(rows: second, offsets: [1], destination: 0))
        try arrangement.move(up, in: &todos, at: at)
        XCTAssertEqual(try todos.list("main")["items"], original)
    }

    func testHiddenParentAndFoldedDescendantsRemainSeparateAcrossVisibleMoves() throws {
        let hidden = [item("hidden", 1, done: true), item("hiddenChild", 2, done: true)]
        let rows = [item("b", 1), item("b1", 2)] + hidden + [item("c"), item("c1", 1)]
        let original = try TodoLists(payload([list(rows, hideCompleted: true)]))
        let mode = TodoArrangement.items("main", collapsed: ["b", "c"])
        let group = try XCTUnwrap(mode.groups(original).first?.rows)
        XCTAssertEqual(ids(group), ["b", "c"])
        let move = try XCTUnwrap(TodoMove(rows: group, offsets: [1], destination: 0))
        var todos = original
        XCTAssertThrowsError(try mode.move(move, in: &todos, at: at))
        XCTAssertTrue(todos == original)

        let siblings = [item("b", 1), item("b1", 2)] + hidden + [item("c", 1), item("c1", 2)]
        var permitted = try TodoLists(payload([list(siblings, hideCompleted: true)]))
        try mode.move(move, in: &permitted, at: at)
        XCTAssertEqual(ids(try permitted.list("main")["items"].items), ["c", "c1", "b", "b1", "hidden", "hiddenChild"])
    }
}
