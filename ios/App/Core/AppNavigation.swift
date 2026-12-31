import Observation

@MainActor @Observable
final class AppNavigation {
    private(set) var selection = "home"

    func open(_ id: String) {
        selection = id
    }
}
