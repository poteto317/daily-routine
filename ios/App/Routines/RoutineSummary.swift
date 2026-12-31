import SwiftUI

struct RoutineSummary: View {
    let agenda: RoutineAgenda
    let returnToday: () -> Void
    @ScaledMetric(relativeTo: .body) private var wide: CGFloat = 600

    private var progress: RoutineProgress { agenda.progress }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .center, spacing: 28) {
                    date
                    meter
                }
                .frame(minWidth: wide)
                VStack(alignment: .leading, spacing: 14) { date; meter }
            }
            if progress.count > 0 || agenda.selected != agenda.today {
                Divider().overlay(.white.opacity(0.28))
                next
            }
        }
        .foregroundStyle(.white)
        .padding(18)
        .background {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(LinearGradient(colors: [Color(red: 0.17, green: 0.26, blue: 0.68),
                                              Color(red: 0.14, green: 0.38, blue: 0.73)],
                                     startPoint: .topLeading, endPoint: .bottomTrailing))
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("routine.progress")
    }

    private var date: some View {
        Label {
            Text(agenda.dateLabel)
                .font(.title2.bold())
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
        } icon: {
            Image(systemName: "calendar")
                .font(.title2.weight(.semibold))
                .accessibilityHidden(true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var meter: some View {
        VStack(alignment: .leading, spacing: 8) {
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .firstTextBaseline) {
                    countText.fixedSize()
                    Spacer(minLength: 8)
                    minuteText.fixedSize()
                }
                VStack(alignment: .leading, spacing: 4) { countText; minuteText }
            }
            GeometryReader { bounds in
                Capsule().fill(.white.opacity(0.24))
                    .overlay(alignment: .leading) {
                        Capsule().fill(Color(red: 0.53, green: 0.96, blue: 0.84))
                            .frame(width: bounds.size.width * progress.fraction)
                    }
            }
            .frame(height: 8)
        }
        .monospacedDigit()
        .accessibilityElement(children: .combine)
        .accessibilityLabel("今日の進捗")
        .accessibilityValue("\(progress.count)件中\(progress.done)件、\(progress.totalMinutes)分中\(progress.completedMinutes)分完了")
    }

    private var countText: some View {
        Text("今日の進捗  \(progress.done) / \(progress.count)件").font(.subheadline.bold())
    }

    private var minuteText: some View {
        Text("\(progress.completedMinutes) / \(progress.totalMinutes)分").font(.subheadline)
    }

    @ViewBuilder private var next: some View {
        if agenda.selected != agenda.today {
            Button(action: returnToday) {
                Label("今日の予定に戻る", systemImage: "arrow.uturn.backward")
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .background(.white.opacity(0.16), in: .rect(cornerRadius: 12))
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("routine.today")
        } else if let row = progress.next {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 12) {
                    nextLabel(row).fixedSize()
                    Text(row.title).font(.headline).lineLimit(2)
                }
                VStack(alignment: .leading, spacing: 6) {
                    nextLabel(row)
                    Text(row.title).font(.headline).fixedSize(horizontal: false, vertical: true)
                }
            }
            .accessibilityElement(children: .combine)
        } else {
            Label("今日の予定はすべて完了", systemImage: "checkmark.seal.fill").font(.headline)
        }
    }

    private func nextLabel(_ row: RoutineRow) -> some View {
        Text((agenda.status(row) == .overdue ? "未完了  " : "次は  ") + row.start)
            .font(.subheadline.bold())
            .monospacedDigit()
            .padding(.vertical, 5)
            .padding(.horizontal, 10)
            .background(.white.opacity(0.16), in: .capsule)
    }
}
