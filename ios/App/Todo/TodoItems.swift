import Foundation

extension TodoLists {
    private mutating func changeItem(in listID: String, id: String, at: String,
                                     _ change: (inout J) throws -> Void) throws {
        try update(listID, at: at) { list in
            var rows = list["items"].items
            guard let index = rows.firstIndex(where: { $0.todoID == id }) else { throw TodoError.changed }
            try change(&rows[index])
            list["items"] = .array(rows)
        }
    }

    mutating func editItem(in listID: String, id: String, title: String, categoryID: String?,
                           color: String?, at: String) throws {
        let exists = categories.contains { $0.todoID == categoryID }
        try changeItem(in: listID, id: id, at: at) { row in
            row["title"] = .string(try TodoValidation.name(title))
            if row["categoryId"].string != categoryID {
                guard categoryID == nil || exists else { throw TodoError.changed }
                row.fields["categoryId"] = categoryID.map(J.string)
            }
            if row["bgColor"].string != color { row.fields["bgColor"] = color.map(J.string) }
        }
    }

    mutating func toggle(in listID: String, id: String, at: String) throws {
        try changeItem(in: listID, id: id, at: at) { $0["isCompleted"] = .bool(!$0.todoDone) }
    }

    mutating func deleteItem(in listID: String, id: String, at: String) throws {
        try update(listID, at: at) { list in
            guard let index = list["items"].items.firstIndex(where: { $0.todoID == id }) else {
                throw TodoError.changed
            }
            list["items"].items.remove(at: index)
        }
    }

    mutating func setColor(in listID: String, color: String?, selected: Set<String>? = nil, at: String) throws {
        try update(listID, at: at) { list in
            let items = list["items"].items
            if let selected {
                guard !selected.isEmpty, selected.isSubset(of: items.map(\.todoID)) else { throw TodoError.changed }
            } else {
                list.fields["defaultItemBgColor"] = color.map(J.string)
            }
            list["items"] = .array(items.map { item in
                guard selected?.contains(item.todoID) != false else { return item }
                var row = item
                row.fields["bgColor"] = color.map(J.string)
                return row
            })
        }
    }

    static func canShift(_ rows: [J], index: Int, by delta: Int) -> Bool {
        guard rows.indices.contains(index), delta == 1 || delta == -1 else { return false }
        let next = rows[index].todoDepth + delta
        let limit = index == 0 ? 0 : min(rows[index - 1].todoDepth + 1, 3)
        return (0...3).contains(next) && (delta == -1 || next <= limit)
    }

    mutating func shift(in listID: String, id: String, by delta: Int, at: String) throws {
        try update(listID, at: at) { list in
            var rows = list["items"].items
            guard let index = rows.firstIndex(where: { $0.todoID == id }) else { throw TodoError.changed }
            guard Self.canShift(rows, index: index, by: delta) else { throw TodoError.level }
            rows[index]["indent"] = .int(rows[index].todoDepth + delta)
            list["items"] = .array(rows)
        }
    }
}
