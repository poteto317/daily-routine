import Observation

@MainActor @Observable
final class AppNavigation {
    private(set) var path: [String] = []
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

    func reconcile(_ routes: AppRoutes) {
        if !path.allSatisfy(routes.contains) { open("home") }
    }
}
