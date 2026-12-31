import Observation

@MainActor @Observable
final class AppNavigation {
    private(set) var path: [String] = [] {
        didSet { if protectedTodo != selection { protectedTodo = nil } }
    }
    var selection: String { path.last ?? "home" }

    /// 画面内のリンクは「戻る」の履歴に残す。循環する場合は既存の画面に戻す。
    func open(_ id: String) {
        guard AppPage(rawValue: id) != nil || AppPage.listID(id) != nil else { return }
        if id == "home" { path.removeAll() }
        else if let index = path.firstIndex(of: id) { path = Array(path[...index]) }
        else { path.append(id) }
    }

    func select(_ id: String) {
        path = id == "home" ? [] : [id]
    }

    func back(to previous: [String]) {
        guard path.starts(with: previous) else { return }
        path = previous
    }

    // 編集中の画面だけを保つ。削除済みのリストを新しい遷移先には加えない。
    private(set) var protectedTodo: String?

    func protectTodo(_ id: String, editing: Bool) {
        let route = TodoMenuOrder.route(id)
        if editing && route == selection { protectedTodo = route }
        else if !editing && protectedTodo == route { protectedTodo = nil }
    }

    func shows(_ id: String, in routes: AppRoutes) -> Bool {
        routes.contains(id) || (id == protectedTodo && id == selection && AppPage.listID(id) != nil)
    }

    func reconcile(_ routes: AppRoutes) {
        // 途中の Todo リストもまとめて消え得る。権限失効など他の無効な経路は即座に閉じる。
        let editing = protectedTodo == selection
        if !path.allSatisfy({ routes.contains($0) || (editing && AppPage.listID($0) != nil) }) {
            open("home")
        }
    }
}
