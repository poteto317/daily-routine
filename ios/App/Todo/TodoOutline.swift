import Foundation

extension J {
    var todoID: String { self["id"].string ?? "" }
    var todoTitle: String { self["title"].string ?? "" }
    var todoDepth: Int { self["indent"].int ?? 0 }
    var todoDone: Bool { self["isCompleted"].bool == true }
}

enum TodoError: LocalizedError {
    case invalid, changed, duplicate, empty, destination, completed, level, reparenting, busy

    var errorDescription: String? {
        switch self {
        case .invalid: "Todoの形式を確認できません。保存せずに中止しました。"
        case .changed: "Todoが変更されました。最新の内容を確認してください。"
        case .duplicate: "同じIDのTodoがあるため、保存できません。"
        case .empty: "名前を入力してください。"
        case .destination: "移動先を確認してください。自分や子孫の下には移動できません。"
        case .completed: "完了した親の下には追加できません。"
        case .level: "階層は0から3の範囲で指定してください。"
        case .reparenting:
            "この順にすると、親のTodoが別のTodoの子になります。「階層を編集」で親を階層0に直してから並べ替えてください。"
        case .busy: "保存が完了するまでお待ちください。"
        }
    }
}

struct TodoProgress {
    let completed: Int
    let total: Int

    init(_ items: [J]) {
        completed = items.filter(\.todoDone).count
        total = items.count
    }

    var fraction: Double { total == 0 ? 0 : Double(completed) / Double(total) }
    var percent: Int { Int((fraction * 100).rounded()) }
}

/// 表示順と保存順を区別する。並べ替えの境界と挿入先は、必ず全件の配列で調べる。
struct TodoOutline {
    struct Section: Hashable {
        let completed: Bool
        let categoryID: String?
    }

    let list: J
    let items: [J]
    let visible: [J]
    let ordered: [J]
    let progress: TodoProgress
    let categories: [String: J]
    let collapsed: Set<String>
    private let visibleIDs: Set<String>
    private let indices: [String: Int]
    private let anchors: [String: Range<Int>]

    init(list: J, categories: [J] = [], collapsed: Set<String> = []) throws {
        try TodoValidation.list(list)
        try TodoValidation.categories(categories)
        self.list = list
        self.collapsed = collapsed
        let items = list["items"].items
        self.items = items
        progress = TodoProgress(items)
        indices = Dictionary(uniqueKeysWithValues: items.indices.map { (items[$0].todoID, $0) })
        anchors = Dictionary(uniqueKeysWithValues: Self.blocks(items).map { (items[$0.lowerBound].todoID, $0) })
        self.categories = Dictionary(uniqueKeysWithValues: categories.map { ($0.todoID, $0) })

        // 完了を隠した親の折りたたみは無視する。非表示行も、直前の親子関係を区切る。
        let hide = list["hideCompleted"].bool == true
        var closedDepth = Int.max
        let rows = items.filter { row in
            guard row.todoDepth <= closedDepth else { return false }
            let shown = !hide || !row.todoDone
            closedDepth = shown && collapsed.contains(row.todoID) ? row.todoDepth : Int.max
            return shown
        }
        visible = rows
        visibleIDs = Set(rows.map(\.todoID))
        let ranks = Dictionary(uniqueKeysWithValues: categories.indices.map { (categories[$0].todoID, $0) })
        func rank(_ range: Range<Int>) -> Int {
            let row = rows[range.lowerBound]
            let category = row["categoryId"].string.flatMap { ranks[$0] } ?? categories.count
            return (row.todoDone ? categories.count + 1 : 0) + category
        }
        ordered = Self.blocks(rows).sorted { rank($0) < rank($1) }.flatMap { rows[$0] }
    }

    static func family(_ rows: [J], startingAt index: Int) -> Range<Int> {
        var end = index + 1
        while end < rows.count, rows[end].todoDepth > rows[index].todoDepth { end += 1 }
        return index..<end
    }

    private static func blocks(_ rows: [J]) -> [Range<Int>] {
        var ranges = [Range<Int>]()
        var start = 0
        while start < rows.count {
            let range = family(rows, startingAt: start)
            ranges.append(range)
            start = range.upperBound
        }
        return ranges
    }

    func category(of row: J) -> J? { row["categoryId"].string.flatMap { categories[$0] } }

    func color(of row: J) -> String? { category(of: row)?["color"].string ?? row["bgColor"].string }

    func section(of row: J) -> Section {
        Section(completed: row.todoDone, categoryID: category(of: row)?.todoID)
    }

    func hasChildren(_ id: String) -> Bool {
        guard let index = indices[id] else { return false }
        let hide = list["hideCompleted"].bool == true
        return Self.family(items, startingAt: index).dropFirst().contains { !hide || !items[$0].todoDone }
    }

    func isAnchor(_ id: String) -> Bool { anchors[id] != nil }

    /// 先頭の親を削除した直後は、階層 1 以上の行が独立した親になり得る。
    /// 折りたたみや完了の非表示にかかわらず、移動後もすべての親が独立していることを確認する。
    func preservesAnchors(in rows: [J]) -> Bool {
        let movedIDs = Set(Self.blocks(rows).map { rows[$0.lowerBound].todoID })
        return movedIDs == Set(anchors.keys)
    }

    func canInsert(below id: String) -> Bool {
        guard let index = indices[id] else { return false }
        return !(isAnchor(id) && items[index].todoDone)
    }

    func adding(title: String, id: String, at: String, below target: String? = nil) throws -> [J] {
        let id = try TodoValidation.name(id)
        guard indices[id] == nil else { throw TodoError.duplicate }
        var row: J = ["id": .string(id), "title": .string(try TodoValidation.name(title)),
                      "isCompleted": false, "createdAt": .string(at)]
        row.fields["bgColor"] = list.fields["defaultItemBgColor"]
        var insertion = list["addItemPosition"].string == "first" ? 0 : items.count
        if let target {
            guard let index = indices[target], visibleIDs.contains(target) else { throw TodoError.changed }
            guard canInsert(below: target) else { throw TodoError.completed }
            let family = Self.family(items, startingAt: index)
            let asChild = family.dropFirst().contains { visibleIDs.contains(items[$0].todoID) }
            let depth = asChild ? max(items[index].todoDepth + 1, items[index + 1].todoDepth) : items[index].todoDepth
            insertion = asChild ? index + 1 : family.upperBound
            if depth > 0 { row["indent"] = .int(depth) }
            row.fields["categoryId"] = items[index].fields["categoryId"]
        }
        var next = items
        next.insert(row, at: insertion)
        return next
    }

    func canMove(from: String, to: String) -> Bool {
        guard from != to, let start = anchors[from], let end = anchors[to] else { return false }
        return section(of: items[start.lowerBound]) == section(of: items[end.lowerBound])
    }

    func moving(from: String, to: String) throws -> [J] {
        guard canMove(from: from, to: to), let start = anchors[from], let end = anchors[to] else {
            throw TodoError.destination
        }
        let position = start.lowerBound < end.lowerBound ? end.upperBound - start.count : end.lowerBound
        var next = items
        next.removeSubrange(start)
        next.insert(contentsOf: items[start], at: position)
        return next
    }
}
