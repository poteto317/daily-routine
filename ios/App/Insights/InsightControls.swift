import SwiftUI

struct InsightPeriodBar: View {
    @Binding var cursor: InsightSelection
    let period: InsightPeriod
    let today: String
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let title = Text(period.title(containing: cursor.anchor ?? today))
            .font(.headline).multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity)
            .accessibilityAddTraits(.isHeader)
            .accessibilityIdentifier("insights.period")
        VStack(spacing: 8) {
            if size.isAccessibilitySize { title }
            HStack(spacing: 6) {
                arrow(-1)
                if !size.isAccessibilitySize { title }
                if size.isAccessibilitySize { Spacer(minLength: 0) }
                Button { cursor.reset() } label: {
                    Text("今" + period.unit)
                        .font(.subheadline.bold())
                        .padding(.horizontal, 10)
                        .frame(minWidth: 44, minHeight: 44)
                        .background(DailyTheme.blue.opacity(0.10), in: .rect(cornerRadius: 14))
                }
                .accessibilityIdentifier("insights.current")
                if size.isAccessibilitySize { Spacer(minLength: 0) }
                arrow(1)
            }
            .buttonStyle(.plain)
            .foregroundStyle(DailyTheme.blue)
        }
    }

    private func arrow(_ direction: Int) -> some View {
        Button { cursor.move(direction, period: period, today: today) } label: {
            Image(systemName: direction < 0 ? "chevron.left" : "chevron.right")
                .font(.body.bold())
                .frame(minWidth: 44, minHeight: 44)
                .background(DailyTheme.surface, in: .rect(cornerRadius: 14))
        }
        .accessibilityLabel((direction < 0 ? "前の" : "次の") + period.unit)
        .accessibilityIdentifier(direction < 0 ? "insights.previous" : "insights.next")
    }
}

private struct InsightRequest: Equatable {
    let session: UUID
    let revision: Int
    let on: String
    let today: String
    let period: InsightPeriod

    func calculate(_ data: J) async throws -> Summary {
        try Task.checkCancellation()
        return try Summary(data, on: on, today: today, period: period)
    }
}

/// 長い履歴の走査を画面の描画から分離。表示期間、利用者、日付、編集世代の違う集計は表示しない。
struct InsightContent<Content: View>: View {
    let day: String
    let period: InsightPeriod
    @ViewBuilder let content: (Summary) -> Content
    @Environment(DailyStore.self) private var store
    @Environment(AppNavigation.self) private var navigation
    @State private var loaded: InsightRequest?
    @State private var result: Result<Summary, Error>?

    var body: some View {
        let request = InsightRequest(session: store.sessionID, revision: store.revision,
                                     on: day, today: store.today, period: period)
        Group {
            if loaded == request, store.isCurrent, let result {
                switch result {
                case .success(let summary):
                    content(summary)
                case .failure(let error):
                    DailySection("集計できません", systemImage: "exclamationmark.triangle", tint: DailyTheme.warm) {
                        Text(error.localizedDescription)
                        Button("ルーティンを確認") { navigation.open("home") }
                            .frame(minHeight: 44)
                    }
                }
            } else {
                ProgressView("集計中…").frame(maxWidth: .infinity).padding()
            }
        }
        .task(id: request) {
            guard loaded != request, store.isCurrent else { return }
            let updated: Result<Summary, Error>
            do { updated = .success(try await request.calculate(store.data)) }
            catch { updated = .failure(error) }
            guard !Task.isCancelled, store.isCurrent else { return }
            result = updated
            loaded = request
        }
    }
}
