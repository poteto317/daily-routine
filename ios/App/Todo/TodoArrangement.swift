import Foundation

/// SwiftUI の挿入位置を、操作した時点の「行の ID」と「相手の ID」に変換する。
struct TodoMove {
    let from: String
    let to: String
    let visibleIDs: [String]

    init?(rows: [J], offsets: IndexSet, destination: Int) {
        guard offsets.count == 1, let index = offsets.first, rows.indices.contains(index),
              (0...rows.count).contains(destination) else { return nil }
        let target = destination > index ? destination - 1 : destination
        guard rows.indices.contains(target), target != index else { return nil }
        from = rows[index].todoID
        to = rows[target].todoID
        visibleIDs = rows.map(\.todoID)
    }
}

enum TodoArrangement {
    case lists, categories, items(String, collapsed: Set<String>), hierarchy(String)

    struct Group: Identifiable {
        let id: TodoOutline.Section?
        let title: String
        var rows: [J]
    }

    var title: String {
        switch self {
        case .lists: "リストの並べ替え"
        case .categories: "カテゴリの並べ替え"
        case .items: "Todoの並べ替え"
        case .hierarchy: "階層の編集"
        }
    }

    var instructions: String {
        switch self {
        case .lists: "右のハンドルをドラッグするか、矢印で移動します。非表示のリストも含め、メニューと同じ順に並びます。"
        case .categories: "右のハンドルをドラッグするか、矢印で移動します。すべてのリストの分類順に反映されます。"
        case .items: "同じカテゴリ・完了状態の親同士を、右のハンドルか矢印で移動します。非表示の子孫も一緒に移動します。"
        case .hierarchy: "完了・折りたたみを含む全件を保存順に表示します。右へスワイプで一段深く、左へスワイプで一段浅くします。"
        }
    }

    func groups(_ todos: TodoLists) throws -> [Group] {
        switch self {
        case .lists:
            return [Group(id: nil, title: "リスト", rows: todos.orderedLists)]
        case .categories:
            return [Group(id: nil, title: "カテゴリ", rows: todos.categories)]
        case .hierarchy(let id):
            return [Group(id: nil, title: "保存順", rows: try todos.list(id)["items"].items)]
        case .items(let id, let collapsed):
            let outline = try TodoOutline(list: todos.list(id), categories: todos.categories, collapsed: collapsed)
            var result: [Group] = []
            for row in outline.ordered where outline.isAnchor(row.todoID) {
                let section = outline.section(of: row)
                if result.last?.id != section {
                    let status = section.completed ? "完了" : "未完了"
                    let group = outline.category(of: row)?["name"].string ?? "未分類"
                    result.append(Group(id: section, title: "\(status) ・ \(group)", rows: []))
                }
                result[result.count - 1].rows.append(row)
            }
            return result
        }
    }

    func move(_ move: TodoMove, in todos: inout TodoLists, at: String) throws {
        guard try groups(todos).contains(where: { $0.rows.map(\.todoID) == move.visibleIDs }) else {
            throw TodoError.changed
        }
        switch self {
        case .lists: try todos.moveList(from: move.from, to: move.to)
        case .categories: try todos.moveCategory(from: move.from, to: move.to)
        case .items(let id, let collapsed):
            let outline = try TodoOutline(list: todos.list(id), categories: todos.categories, collapsed: collapsed)
            let rows = try outline.moving(from: move.from, to: move.to)
            guard outline.preservesAnchors(in: rows) else { throw TodoError.reparenting }
            try todos.update(id, at: at) { $0["items"] = .array(rows) }
        case .hierarchy: throw TodoError.destination
        }
    }
}
