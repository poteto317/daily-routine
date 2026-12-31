import Foundation

/// 端末と Web で共有する 2 つの配列を扱う。未対応の属性は元の JSON のまま残す。
struct TodoLists: Equatable {
    private(set) var lists: [J]
    private(set) var categories: [J]
    private(set) var menuOrder: [String]?

    init(_ data: J) throws {
        lists = try TodoValidation.rows(data["todoLists"])
        for list in lists { try TodoValidation.list(list) }
        guard case .array(let categories) = data["todoCategories"] else { throw TodoError.invalid }
        try TodoValidation.categories(categories)
        self.categories = categories
        if let order = data["settings"].fields["menuOrder"] {
            guard case .array(let ids) = order, ids.allSatisfy({ $0.string != nil }) else { throw TodoError.invalid }
            menuOrder = ids.compactMap(\.string)
        }
    }

    var fullMenuOrder: [String] { TodoMenuOrder.full(saved: menuOrder ?? [], listIDs: lists.map(\.todoID)) }

    var orderedLists: [J] {
        let byID = Dictionary(uniqueKeysWithValues: lists.map { (TodoMenuOrder.route($0.todoID), $0) })
        return fullMenuOrder.compactMap { byID[$0] }
    }

    var menuLists: [J] { orderedLists.filter { $0["isHidden"].bool != true } }

    func list(_ id: String) throws -> J {
        guard let list = lists.first(where: { $0.todoID == id }) else { throw TodoError.changed }
        return list
    }

    private func newID(_ id: String, excluding ids: Set<String>) throws -> String {
        let value = try TodoValidation.name(id)
        guard !ids.contains(value) else { throw TodoError.duplicate }
        return value
    }

    mutating func createList(title: String, id: String = UUID().uuidString, at: String) throws {
        let new = try newID(id, excluding: Set(lists.map(\.todoID)).union(["management"]))
        lists.append(["id": .string(new), "title": .string(try TodoValidation.name(title)), "items": [],
                      "createdAt": .string(at), "updatedAt": .string(at)])
    }

    mutating func update(_ id: String, at: String, _ change: (inout J) throws -> Void) throws {
        guard let index = lists.firstIndex(where: { $0.todoID == id }) else { throw TodoError.changed }
        var draft = lists[index]
        try change(&draft)
        guard draft != lists[index] else { return }
        guard draft.todoID == id else { throw TodoError.changed }
        try TodoValidation.list(draft)
        draft["updatedAt"] = .string(at)
        lists[index] = draft
    }

    mutating func configure(_ id: String, title: String, position: String, color: String?,
                            hideCompleted: Bool, hidden: Bool, at: String) throws {
        try update(id, at: at) { list in
            list["title"] = .string(try TodoValidation.name(title))
            if (list["addItemPosition"].string ?? "last") != position {
                guard ["first", "last"].contains(position) else { throw TodoError.invalid }
                list["addItemPosition"] = .string(position)
            }
            if list["defaultItemBgColor"].string != color { list.fields["defaultItemBgColor"] = color.map(J.string) }
            if (list["hideCompleted"].bool ?? false) != hideCompleted { list["hideCompleted"] = .bool(hideCompleted) }
            if (list["isHidden"].bool ?? false) != hidden { list["isHidden"] = .bool(hidden) }
        }
    }

    mutating func duplicate(_ id: String, title: String, at: String,
                            nextID: () -> String = { UUID().uuidString }) throws {
        var copy = try list(id)
        var used = Set(lists.map(\.todoID)).union(["management"])
        used.formUnion(lists.flatMap { $0["items"].items.map(\.todoID) })
        let new = try newID(nextID(), excluding: used)
        used.insert(new)
        copy["id"] = .string(new)
        copy["title"] = .string(try TodoValidation.name(title))
        copy["createdAt"] = .string(at)
        copy["updatedAt"] = .string(at)
        copy["items"] = .array(try copy["items"].items.map { item in
            var row = item
            let id = try newID(nextID(), excluding: used)
            used.insert(id)
            row["id"] = .string(id)
            row["createdAt"] = .string(at)
            return row
        })
        lists.append(copy)
    }

    mutating func deleteList(_ id: String) throws {
        guard let index = lists.firstIndex(where: { $0.todoID == id }) else { throw TodoError.changed }
        lists.remove(at: index)
    }

    mutating func moveList(from: String, to: String) throws {
        let displayed = orderedLists
        var slots = try Self.move(displayed, from: from, to: to).map { TodoMenuOrder.route($0.todoID) }.makeIterator()
        let dynamic = Set(displayed.map { TodoMenuOrder.route($0.todoID) })
        menuOrder = fullMenuOrder.map { dynamic.contains($0) ? slots.next() ?? $0 : $0 }
    }

    mutating func createCategory(name: String, color: String?, id: String = UUID().uuidString, at: String) throws {
        let new = try newID(id, excluding: Set(categories.map(\.todoID)))
        var row: J = ["id": .string(new), "name": .string(try TodoValidation.name(name)), "createdAt": .string(at)]
        row.fields["color"] = color.map(J.string)
        categories.append(row)
    }

    mutating func editCategory(_ id: String, name: String, color: String?) throws {
        guard let index = categories.firstIndex(where: { $0.todoID == id }) else { throw TodoError.changed }
        categories[index]["name"] = .string(try TodoValidation.name(name))
        if categories[index]["color"].string != color { categories[index].fields["color"] = color.map(J.string) }
    }

    mutating func deleteCategory(_ id: String) throws {
        guard let index = categories.firstIndex(where: { $0.todoID == id }) else { throw TodoError.changed }
        // アイテム側の categoryId は Web と同様にそのまま保持し、未分類として表示する。
        categories.remove(at: index)
    }

    mutating func moveCategory(from: String, to: String) throws {
        categories = try Self.move(categories, from: from, to: to)
    }

    private static func move(_ rows: [J], from: String, to: String) throws -> [J] {
        guard from != to, let start = rows.firstIndex(where: { $0.todoID == from }),
              let end = rows.firstIndex(where: { $0.todoID == to }) else { throw TodoError.changed }
        var next = rows
        next.insert(next.remove(at: start), at: end)
        return next
    }

    mutating func paste(_ cut: TodoCut, into target: String, at: String, below: String? = nil) throws {
        var data: J = ["todoLists": .array(lists)]
        try cut.paste(into: target, in: &data, at: at, below: below)
        lists = data["todoLists"].items
    }

    func write(to data: inout J) throws {
        guard case .object = data["settings"] else { throw TodoError.invalid }
        data["todoLists"] = .array(lists)
        data["todoCategories"] = .array(categories)
        data["settings"].fields["menuOrder"] = menuOrder.map { .array($0.map(J.string)) }
    }
}
