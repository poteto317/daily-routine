import Foundation

enum TodoValidation {
    static func name(_ string: String) throws -> String {
        let trimmed = string.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { throw TodoError.empty }
        return trimmed
    }

    static func rows(_ value: J) throws -> [J] {
        guard case .array(let rows) = value else { throw TodoError.invalid }
        var ids: Set<String> = []
        for row in rows {
            guard !row.todoID.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                throw TodoError.invalid
            }
            guard ids.insert(row.todoID).inserted else { throw TodoError.duplicate }
        }
        return rows
    }

    static func list(_ list: J) throws {
        guard !list.todoID.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              list.todoID != "management", list["title"].string != nil,
              list["isHidden"] == .null || list["isHidden"].bool != nil,
              list["hideCompleted"] == .null || list["hideCompleted"].bool != nil,
              list["defaultItemBgColor"] == .null || list["defaultItemBgColor"].string != nil,
              list["addItemPosition"] == .null || list["addItemPosition"].string != nil else {
            throw TodoError.invalid
        }
        for item in try rows(list["items"]) {
            guard item["title"].string != nil,
                  item["categoryId"] == .null || item["categoryId"].string != nil,
                  item["bgColor"] == .null || item["bgColor"].string != nil,
                  item["isCompleted"] == .null || item["isCompleted"].bool != nil,
                  item["indent"] == .null || (0...3).contains(item["indent"].int ?? -1) else {
                throw TodoError.invalid
            }
        }
    }

    static func categories(_ rows: [J]) throws {
        for category in try self.rows(.array(rows)) {
            guard category["name"].string != nil,
                  category["color"] == .null || category["color"].string != nil else { throw TodoError.invalid }
        }
    }
}
