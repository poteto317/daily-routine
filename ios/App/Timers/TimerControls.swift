import SwiftUI

@MainActor @Observable
final class TimerOperation {
    private(set) var busy = false
    var issue: String?

    /// 同一イベントループ内の連打も、保存タスクを作る前に止める。
    func perform(_ action: @escaping @MainActor () async throws -> Void) {
        guard !busy else { return }
        issue = nil
        busy = true
        Task {
            defer { busy = false }
            do { try await action() }
            catch { issue = error.localizedDescription }
        }
    }
}

struct TimerFeedback: View {
    let operation: TimerOperation

    var body: some View {
        if operation.busy {
            ProgressView("保存中…")
        } else if let issue = operation.issue {
            Label(issue, systemImage: "exclamationmark.triangle")
                .font(.subheadline)
                .foregroundStyle(DailyTheme.warm)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}

struct TimerActionButton: View {
    let title: String
    let symbol: String
    let tint: Color
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Label(title, systemImage: symbol)
                .font(.headline)
                .foregroundStyle(DailyTheme.surface)
                .frame(maxWidth: .infinity, minHeight: 32)
        }
        .buttonStyle(.borderedProminent)
        .controlSize(.large)
        .tint(tint)
    }
}

/// 計測中だけ秒の境界で数字を更新する。経過秒数を描画回数からは計算しない。
struct TimerReadout<Content: View>: View {
    let anchor: Date?
    @ViewBuilder let display: (Date) -> Content

    var body: some View {
        if let anchor {
            let now = Date()
            let offset = now.timeIntervalSince(anchor).rounded(.down)
            TimelineView(.periodic(from: anchor + offset, by: 1)) { context in
                VStack(spacing: 14) { display(max(context.date, Date())) }
            }
        } else {
            VStack(spacing: 14) { display(Date()) }
        }
    }
}
