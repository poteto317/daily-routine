import Foundation
import Observation

@MainActor @Observable
final class AppNavigation {
    private(set) var path: [String] = [] {
        didSet {
            if protectedTodo != selection { protectedTodo = nil }
            if oldValue.last != path.last { editors.removeAll() }
        }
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

    // 表示設定で隠せる一般画面だけに限定する。権限が必要な画面を例外に含めない。
    private func allowsDraft(_ id: String) -> Bool {
        switch AppPage(rawValue: id) {
        case .journal, .weeklyLog, .weight, .workout, .exercises, .meal, .pomodoro, .worktracker,
             .budget, .allowance, .categories, .shopping, .preset, .weather, .location: true
        default: false
        }
    }

    private var editors = Set<UUID>()
    var protectingDraft: Bool { !editors.isEmpty || protectedTodo == selection }

    func protectDraft(_ editor: UUID, page: String, editing: Bool) {
        guard selection == page, allowsDraft(page) else { return }
        if editing { editors.insert(editor) }
        else { editors.remove(editor) }
    }

    func shows(_ id: String, in routes: AppRoutes) -> Bool {
        routes.contains(id) || (id == selection && protectingDraft &&
            (allowsDraft(id) || AppPage.listID(id) != nil))
    }

    func reconcile(_ routes: AppRoutes) {
        // 編集中は非表示になった親を履歴にだけ残す。管理権限を失った場合は履歴ごと閉じる。
        if !path.allSatisfy({ routes.contains($0) || (protectingDraft && (allowsDraft($0) || AppPage.listID($0) != nil)) }) {
            open("home")
        }
    }
}
