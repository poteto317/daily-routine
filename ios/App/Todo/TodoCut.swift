import Foundation

/// 切り取り中は元データを変更しない。貼り付け時にだけ両方のリストを一度に置き換える。
struct TodoCut {
    let source: J
    let selected: Set<String>
    let moving: [J]
    private let remaining: [J]
    private let shallowest: Int
    private let deepest: Int
    private let forbidden: Set<String>

    init(source: J, selected: Set<String>) throws {
        try TodoValidation.list(source)
        let rows = source["items"].items
        let moving = rows.filter { selected.contains($0.todoID) }
        guard !moving.isEmpty, moving.count == selected.count else { throw TodoError.changed }
        self.source = source
        self.selected = selected
        self.moving = moving
        remaining = rows.filter { !selected.contains($0.todoID) }
        shallowest = moving.map(\.todoDepth).min() ?? 0
        deepest = moving.map(\.todoDepth).max() ?? 0
        var forbidden = selected
        for index in rows.indices where selected.contains(rows[index].todoID) {
            let family = TodoOutline.family(rows, startingAt: index)
            forbidden.formUnion(rows[family].map(\.todoID))
        }
        self.forbidden = forbidden
    }

    func allows(_ target: J) -> Bool {
        if target.todoID == source.todoID { return target == source }
        return target["items"].items.allSatisfy { !selected.contains($0.todoID) }
    }

    func anchors(in target: J) -> [J] {
        guard allows(target) else { return [] }
        return target["items"].items.filter { row in
            (target.todoID != source.todoID || !forbidden.contains(row.todoID)) &&
                row.todoDepth + deepest - shallowest <= 3
        }
    }

    func canPaste(below anchor: String, in target: J) -> Bool {
        anchors(in: target).contains { $0.todoID == anchor }
    }

    func paste(into id: String, in data: inout J, at: String, below anchor: String? = nil) throws {
        var lists = try TodoValidation.rows(data["todoLists"])
        guard let start = lists.firstIndex(where: { $0.todoID == source.todoID }), lists[start] == source,
              let end = lists.firstIndex(where: { $0.todoID == id }) else { throw TodoError.changed }
        let target = lists[end]
        try TodoValidation.list(target)
        var rows = start == end ? remaining : target["items"].items
        guard rows.allSatisfy({ !selected.contains($0.todoID) }) else { throw TodoError.duplicate }

        var position = rows.count
        var depth = 0
        if let anchor {
            guard canPaste(below: anchor, in: target), let index = rows.firstIndex(where: { $0.todoID == anchor })
            else { throw TodoError.destination }
            position = TodoOutline.family(rows, startingAt: index).upperBound
            depth = rows[index].todoDepth
        }
        let pasted = moving.map { original in
            var row = original
            if shallowest != depth { row["indent"] = .int(original.todoDepth - shallowest + depth) }
            return row
        }
        rows.insert(contentsOf: pasted, at: position)
        if start == end, rows == source["items"].items { return }
        if start != end {
            lists[start]["items"] = .array(remaining)
            lists[start]["updatedAt"] = .string(at)
        }
        lists[end]["items"] = .array(rows)
        lists[end]["updatedAt"] = .string(at)
        data["todoLists"] = .array(lists)
    }
}
