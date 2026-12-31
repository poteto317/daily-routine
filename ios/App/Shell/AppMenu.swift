import SwiftUI

struct AppMenu: View {
    @Environment(AppNavigation.self) private var navigation
    @Environment(DailyStore.self) private var store
    @Environment(\.horizontalSizeClass) private var width
    let entries: [MenuEntry]
    let select: (String) -> Void

    var body: some View {
        List {
            if width == .regular {
                Label("デイリールーティン", systemImage: "calendar")
                    .font(.headline)
                    .foregroundStyle(DailyTheme.blue)
                    .accessibilityAddTraits(.isHeader)
            }
            ForEach(entries) { entry in
                let selected = entry.id == navigation.selection
                Button {
                    select(entry.id)
                } label: {
                    Label {
                        Text(verbatim: entry.label)
                            .foregroundStyle(selected ? DailyTheme.blue : Color.primary)
                            .fontWeight(selected ? .semibold : .regular)
                            .fixedSize(horizontal: false, vertical: true)
                    } icon: {
                        Image(systemName: entry.systemImage).foregroundStyle(DailyTheme.blue)
                    }
                    .labelStyle(.titleAndIcon)
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .listRowBackground(selected ? DailyTheme.blue.opacity(0.10) : Color.clear)
                .accessibilityAddTraits(selected ? .isSelected : [])
                .accessibilityIdentifier("menu." + entry.id)
            }
            if store.isLocalOnly {
                Label("端末版", systemImage: "iphone").font(.callout).foregroundStyle(DailyTheme.caption)
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .background(DailyTheme.background)
        .accessibilityIdentifier("shell.list")
    }
}
