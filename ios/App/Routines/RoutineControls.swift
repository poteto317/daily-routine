import SwiftUI

enum RoutinePalette {
    static let muted = text(light: (0.29, 0.33, 0.43), dark: (0.74, 0.80, 0.90))
    static let purple = text(light: (0.42, 0.21, 0.66), dark: (0.84, 0.70, 1))
    static let pink = text(light: (0.64, 0.17, 0.38), dark: (1, 0.66, 0.80))
    static let red = text(light: (0.70, 0.14, 0.21), dark: (1, 0.65, 0.69))

    private static func text(light: (CGFloat, CGFloat, CGFloat), dark: (CGFloat, CGFloat, CGFloat)) -> Color {
        Color(uiColor: UIColor { traits in
            let (red, green, blue) = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: red, green: green, blue: blue, alpha: 1)
        })
    }
}

extension RoutineCategory {
    var symbol: String {
        switch self {
        case .hobby: "paintpalette.fill"
        case .life: "house.fill"
        case .health: "heart.fill"
        case .study: "book.fill"
        case .work: "briefcase.fill"
        case .other: "pin.fill"
        }
    }

    var tint: Color {
        switch self {
        case .hobby: RoutinePalette.purple
        case .life: RoutinePalette.pink
        case .health: DailyTheme.teal
        case .study: DailyTheme.warm
        case .work: DailyTheme.blue
        case .other: RoutinePalette.muted
        }
    }
}

/// 通常は1行。狭い幅と大きい文字では、曜日が隠れないよう2段以上に分ける。
struct RoutineDayPicker: View {
    var days: [Int] = Array(Schedule.dayNames.indices)
    let selected: Set<Int>
    var today: Int?
    var unavailable: Set<Int> = []
    let choose: (Int) -> Void
    @ScaledMetric(relativeTo: .body) private var size: CGFloat = 42

    var body: some View {
        ViewThatFits(in: .horizontal) {
            line(days)
            VStack(spacing: 4) { line(Array(days.prefix(4))); line(Array(days.dropFirst(4))) }
            VStack(spacing: 4) {
                ForEach(Array(stride(from: 0, to: days.count, by: 2)), id: \.self) { index in
                    line(Array(days.dropFirst(index).prefix(2)))
                }
            }
        }
        .buttonStyle(.plain)
    }

    private func line(_ options: [Int]) -> some View {
        HStack(spacing: 1) {
            ForEach(options, id: \.self) { day in
                let picked = selected.contains(day)
                let color = day == 0 || day == Schedule.holiday ? RoutinePalette.red : (day == 6 ? DailyTheme.blue : .primary)
                Button { choose(day) } label: {
                    Text(Schedule.dayNames[day])
                        .font(.body.weight(picked ? .bold : .medium))
                        .foregroundStyle(picked ? Color.white : color)
                        .frame(minWidth: max(44, size), maxWidth: .infinity, minHeight: max(44, size))
                        .background(picked ? Color(red: 0.2, green: 0.32, blue: 0.76) : DailyTheme.surface,
                                    in: .rect(cornerRadius: 14))
                        .overlay(alignment: .bottom) {
                            if today == day {
                                Circle().fill(picked ? Color.white : DailyTheme.blue).frame(width: 4, height: 4).padding(4)
                            }
                        }
                        .contentShape(Rectangle())
                }
                .disabled(unavailable.contains(day))
                .opacity(unavailable.contains(day) ? 0.4 : 1)
                .accessibilityLabel(Schedule.dayLabel(day) + (today == day ? "、今日" : ""))
                .accessibilityAddTraits(picked ? .isSelected : [])
                .accessibilityIdentifier("routine.day.\(day)")
            }
        }
    }
}

@MainActor @Observable
final class RoutineAction {
    private(set) var busy = false
    var issue: String?

    func run(_ operation: @escaping @MainActor () async throws -> Void) {
        guard !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do { try await operation() }
            catch { issue = (error as? LocalizedError)?.errorDescription ?? "操作できませんでした。再度お試しください。" }
        }
    }
}

extension View {
    func routineFeedback(_ action: RoutineAction) -> some View {
        disabled(action.busy)
            .overlay {
                if action.busy {
                    ProgressView("保存中").padding().background(.regularMaterial, in: .rect(cornerRadius: 16))
                }
            }
            .alert("変更できませんでした", isPresented: Binding(get: { action.issue != nil }, set: {
                if !$0 { action.issue = nil }
            })) {
                Button("閉じる", role: .cancel) {}
            } message: { Text(action.issue ?? "") }
    }
}
