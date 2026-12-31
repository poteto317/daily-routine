import SwiftUI

/// Web の VALID_PAGES と Android の AppPage に合わせる。個別 Todo はリスト ID を保持する。
enum AppPage: String {
    case home, journal, settings, calendar, statistics, pomodoro, worktracker, weather, meal, budget, preset
    case weeklyLog = "weekly-log"
    case weight = "weight-tracker"
    case workout = "workout-tracker"
    case shopping = "shopping-list"
    case categories = "budget-category-management"
    case allowance = "budget-allowance-settings"
    case summary = "budget-summary"
    case lists = "todo-lists"
    case manageLists = "todo-list-management"
    case manageCategories = "todo-category-management"
    case sync = "sync-management"
    case matrix = "test-matrix"
    case accounts = "account-admin"
    case report = "bug-report"
    case exercises, location, train, notifications
    case keys = "api-key"

    static func listID(_ id: String) -> String? {
        let prefix = "todo-list-"
        guard id.hasPrefix(prefix), id != manageLists.rawValue, id.count > prefix.count else { return nil }
        return String(id.dropFirst(prefix.count))
    }

    @MainActor @ViewBuilder
    var content: some View {
        switch self {
        case .home: HomeView()
        case .journal: JournalView()
        case .weeklyLog: WeeklyLogView()
        case .settings: SettingsView()
        case .calendar: CalendarView()
        case .statistics: StatisticsView()
        case .pomodoro: PomodoroView()
        case .worktracker: WorkTrackerView()
        case .weight: WeightView()
        case .workout: WorkoutView()
        case .weather: WeatherView()
        case .meal: MealView()
        case .shopping: ShoppingView()
        case .budget: BudgetView()
        case .categories: BudgetSettings(showCategories: true)
        case .allowance: BudgetSettings()
        case .summary: BudgetSummaryView()
        case .preset: PresetView()
        case .lists, .manageLists: TodoManagementView()
        case .manageCategories: TodoManagementView(showCategories: true)
        case .sync: SyncView()
        case .matrix: MatrixView()
        case .accounts: AccountAdminView()
        case .report: ReportView()
        case .exercises: ExercisesView()
        case .location: LocationView()
        case .train: TrainView()
        case .notifications: NotificationView()
        case .keys: APIKeyView()
        }
    }
}

struct AppRoutes: Equatable {
    let menu: [MenuEntry]
    private let available: Set<String>

    @MainActor
    init(store: DailyStore) {
        self.init(data: store.data, admin: store.isAdmin && !store.isAnonymous, local: store.isLocalOnly)
    }

    init(data: J, admin: Bool, local: Bool) {
        menu = menuEntries(data: data, isAdmin: admin && !local)
        var ids = Set(menu.map(\.id))
        ids.formUnion(["train", "notifications", "todo-lists", "todo-category-management"])
        if !local { ids.insert("api-key") }
        if ids.contains("budget") {
            ids.formUnion(["budget-category-management", "budget-allowance-settings", "budget-summary"])
        }
        if ids.contains("workout-tracker") { ids.insert("exercises") }
        if ids.contains("weather") { ids.insert("location") }
        // 「メニューでは非表示」のリストも管理画面からは開ける。
        if let lists = try? TodoLists(data) { ids.formUnion(lists.lists.map { TodoMenuOrder.route($0.todoID) }) }
        available = ids
    }

    func contains(_ id: String) -> Bool {
        available.contains(id) && (AppPage(rawValue: id) != nil || AppPage.listID(id) != nil)
    }
}
