import SwiftUI

struct TodoRow: View {
    enum Action {
        case toggle, select, fold, rename, edit, insert, delete
    }

    @Environment(\.dynamicTypeSize) private var type
    let row: J
    let outline: TodoOutline
    let selecting: Bool
    let selected: Bool
    let onAction: (Action) -> Void

    private var id: String { row.todoID }
    private var category: String? { outline.category(of: row)?["name"].string }
    private var folded: Bool { outline.collapsed.contains(id) }
    private var fill: Color { TodoTone.find(outline.color(of: row)).fill }
    private var hasChildren: Bool { outline.hasChildren(id) }

    var body: some View {
        Group {
            if type.isAccessibilitySize {
                VStack(alignment: .leading, spacing: 0) {
                    title.padding(.horizontal, 8)
                    HStack(spacing: 0) { check; fold; Spacer(); menu }
                }
            } else {
                HStack(spacing: 2) {
                    check
                    title
                    fold
                    menu
                }
            }
        }
        .padding(6)
        .background(fill, in: .rect(cornerRadius: 14))
        .background(DailyTheme.surface, in: .rect(cornerRadius: 14))
        .overlay {
            RoundedRectangle(cornerRadius: 14).strokeBorder(selected ? DailyTheme.teal : DailyTheme.outline,
                                                          lineWidth: selected ? 2 : 1).allowsHitTesting(false)
        }
        .padding(.leading, CGFloat(row.todoDepth) * 12)
    }

    private var title: some View {
        Button {
            onAction(selecting ? .select : .rename)
        } label: {
            VStack(alignment: .leading, spacing: 5) {
                Text(row.todoTitle)
                    .font(.body.weight(row.todoDepth == 0 ? .medium : .regular))
                    .strikethrough(row.todoDone)
                    .foregroundStyle(row.todoDone ? TodoTone.ink : Color.primary)
                    .fixedSize(horizontal: false, vertical: true)
                if let category {
                    Label(category, systemImage: "tag.fill")
                        .font(.caption.weight(.medium)).foregroundStyle(TodoTone.ink)
                }
            }
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(row.todoTitle + "、階層\(row.todoDepth)" + (category.map { "、\($0)" } ?? ""))
        .accessibilityHint(selecting ? "選択を切り替えます" : "名前を編集します")
        .accessibilityIdentifier("todo.title." + id)
    }

    private var check: some View {
        Button {
            onAction(selecting ? .select : .toggle)
        } label: {
            let icon = selecting ? (selected ? "checkmark.square.fill" : "square")
                                 : (row.todoDone ? "checkmark.circle.fill" : "circle")
            Image(systemName: icon)
                .font(.title2)
                .foregroundStyle(row.todoDone || selected ? DailyTheme.teal : TodoTone.ink)
                .frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(row.todoTitle + (selecting ? "を選択" : "の完了を切り替え"))
        .accessibilityValue(selecting ? (selected ? "選択中" : "未選択") : (row.todoDone ? "完了" : "未完了"))
        .accessibilityIdentifier((selecting ? "todo.select." : "todo.check.") + id)
    }

    @ViewBuilder private var fold: some View {
        if hasChildren && !selecting {
            Button {
                onAction(.fold)
            } label: {
                Image(systemName: folded ? "chevron.right" : "chevron.down")
                    .font(.subheadline.weight(.semibold))
                    .frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .accessibilityLabel(row.todoTitle + (folded ? "の子を展開" : "の子を折りたたむ"))
            .accessibilityIdentifier("todo.fold." + id)
        }
    }

    @ViewBuilder private var menu: some View {
        if !selecting {
            Menu {
                Button("編集", systemImage: "pencil") { onAction(.edit) }
                if outline.canInsert(below: id) {
                    Button("下に追加", systemImage: "plus") { onAction(.insert) }
                }
                Button("選択", systemImage: "checkmark.square") { onAction(.select) }
                Divider()
                Button("削除", systemImage: "trash", role: .destructive) { onAction(.delete) }
            } label: {
                Image(systemName: "ellipsis").frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .accessibilityLabel("\(row.todoTitle)の操作")
            .accessibilityIdentifier("todo.menu." + id)
        }
    }
}
