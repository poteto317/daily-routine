import SwiftUI

struct WeatherPlaceControls: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.weatherService) private var service
    let choice: WeatherSelection
    let allowsSearch: Bool
    @Binding var draft: WeatherPlaceDraft?

    var body: some View {
        PlacePicker(store: store, service: service, choice: choice, allowsSearch: allowsSearch, draft: $draft)
            .id(choice.revision)
    }
}

private struct PlacePicker: View {
    @State private var chooser: WeatherChooser
    @Binding private var draft: WeatherPlaceDraft?
    @State private var query = ""
    @State private var locating = false
    @State private var job: Task<Void, Never>?
    @FocusState private var focused: Bool
    let choice: WeatherSelection
    let allowsSearch: Bool

    init(store: DailyStore, service: WeatherService, choice: WeatherSelection, allowsSearch: Bool,
         draft: Binding<WeatherPlaceDraft?>) {
        _draft = draft
        _chooser = State(initialValue: WeatherChooser(store: store, service: service))
        self.choice = choice
        self.allowsSearch = allowsSearch
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if !choice.accepted {
                Button("東京の予報を取得", systemImage: "building.2") { select(.tokyo) }
                    .dailyProminent().controlSize(.large)
                    .disabled(job != nil)
                    .accessibilityIdentifier("weather.tokyo")
            }
            Text("現在地はおおよその位置を1回だけ取得します。送信の前に座標を確認できます。")
                .font(.subheadline).foregroundStyle(.secondary)
            Button("現在地を使用", systemImage: "location") {
                guard job == nil else { return }
                focused = false
                locating = true
                job = Task {
                    await chooser.locate()
                    guard !Task.isCancelled else { return }
                    if let place = chooser.current { select(place) }
                    job = nil
                }
            }
            .buttonStyle(.bordered).controlSize(.large)
            .disabled(job != nil)
            .accessibilityIdentifier("weather.locate")
            if allowsSearch { searchFields }
            if chooser.loading {
                ProgressView(locating ? "現在地を取得中…" : "地域を検索中…")
                Button(locating ? "取得を中止" : "検索を中止", action: stop)
                    .buttonStyle(.bordered).controlSize(.large)
            }
            if let problem = chooser.problem {
                Text(problem).foregroundStyle(.red)
                Button("エラーを閉じる", action: stop).frame(minHeight: 44)
            }
            ForEach(chooser.results) { place in
                Divider()
                Button {
                    select(place)
                } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 5) {
                            Text(place.name ?? "地域").font(.headline)
                            Text(place.point.label).font(.subheadline).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Image(systemName: "chevron.right").accessibilityHidden(true)
                    }
                    .multilineTextAlignment(.leading)
                    .frame(minHeight: 48).contentShape(.rect)
                }
                .accessibilityHint("予報の地点を確認します")
                .accessibilityIdentifier("location.result.\(place.id)")
            }
        }
        .onDisappear(perform: stop)
    }

    @ViewBuilder
    private var searchFields: some View {
        Divider()
        Text("地域を検索").font(.headline).accessibilityAddTraits(.isHeader)
        Text("「検索」を押すと、入力した地域名だけをOpen-Meteoの地名検索に送信します。住所や個人名は入力しないでください。")
            .font(.subheadline).foregroundStyle(.secondary)
        TextField("地域名", text: $query)
            .textFieldStyle(.roundedBorder)
            .frame(minHeight: 44)
            .autocorrectionDisabled()
            .focused($focused)
            .submitLabel(.search)
            .onSubmit(search)
            .disabled(locating && job != nil)
            .onChange(of: query) { _, _ in stop() }
            .accessibilityIdentifier("location.query")
        Button("検索", systemImage: "magnifyingglass", action: search)
            .dailyProminent().controlSize(.large)
            .disabled(query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || job != nil)
            .accessibilityIdentifier("location.search")
    }

    private func select(_ place: WeatherPlace) {
        draft = WeatherPlaceDraft(expected: choice, place: place)
    }

    private func search() {
        guard job == nil, draft == nil else { return }
        focused = false
        locating = false
        job = Task { [query] in
            await chooser.search(query)
            if !Task.isCancelled { job = nil }
        }
    }

    private func stop() {
        job?.cancel()
        job = nil
        chooser.cancel()
    }
}
