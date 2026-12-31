import SwiftUI

struct WeatherPlaceControls: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.weatherService) private var service
    let choice: WeatherSelection
    let allowsSearch: Bool

    var body: some View {
        PlacePicker(store: store, service: service, choice: choice, allowsSearch: allowsSearch)
            .id(choice.revision)
    }
}

private struct PlacePicker: View {
    @Environment(AppNavigation.self) private var navigation
    @State private var chooser: WeatherChooser
    @State private var pending: WeatherPlace?
    @State private var query = ""
    @State private var locating = false
    @State private var job: Task<Void, Never>?
    @FocusState private var focused: Bool
    let choice: WeatherSelection
    let allowsSearch: Bool

    init(store: DailyStore, service: WeatherService, choice: WeatherSelection, allowsSearch: Bool) {
        _chooser = State(initialValue: WeatherChooser(store: store, service: service))
        self.choice = choice
        self.allowsSearch = allowsSearch
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if !choice.accepted {
                Button("東京の予報を取得", systemImage: "building.2") { pending = .tokyo }
                    .buttonStyle(.borderedProminent).controlSize(.large)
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
                    pending = chooser.current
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
                    pending = place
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
        .sheet(item: $pending) { place in
            PlaceConfirmation(expected: choice, place: place) {
                if allowsSearch { navigation.open("weather") }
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
            .buttonStyle(.borderedProminent).controlSize(.large)
            .disabled(query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || job != nil)
            .accessibilityIdentifier("location.search")
    }

    private func search() {
        guard job == nil, pending == nil else { return }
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

private struct PlaceConfirmation: View {
    @Environment(DailyStore.self) private var store
    let expected: WeatherSelection
    let place: WeatherPlace
    let saved: () -> Void
    @State private var preload: Bool

    init(expected: WeatherSelection, place: WeatherPlace, saved: @escaping () -> Void) {
        self.expected = expected
        self.place = place
        self.saved = saved
        _preload = State(initialValue: expected.preload)
    }

    var body: some View {
        RecordEditor("予報の地点を確認", isDirty: preload != expected.preload, save: {
            let enabled = !store.isLocalOnly && preload
            try await store.editBoth { data, local in
                guard (data["settings"]["visibleFeatures"].fields["weather"] ?? true) == true else { throw ProfileError.conflict }
                try expected.select(place, preload: enabled, in: &local)
            }
            guard store.isCurrent else { throw ProfileError.inactive }
            saved()
        }) {
            Section("この端末に保存する地域") {
                Text(place.name ?? "現在地").font(.headline)
                Text(place.point.label).monospacedDigit()
            }
            Section("送信先と目的") {
                Text("予報の取得には小数第2位までに丸めた緯度・経度をOpen-Meteoに送信します。")
                if place.name == nil {
                    Text("市区町村名を調べるため、同じ座標をAppleの地図サービスにも送信します。")
                }
                if store.isLocalOnly {
                    Text("保存後、天気画面で取得・更新ボタンを押したときだけ送信します。")
                } else {
                    Text("保存後、天気画面を開いたときや表示中に、予報を更新するために送信します。")
                }
            }
            if !store.isLocalOnly {
                Section {
                    Toggle("起動時にも更新する", isOn: $preload)
                        .accessibilityIdentifier("location.preload")
                } footer: {
                    Text("オンにすると起動時にも上記の送信先に保存済みの座標を送ります。現在地は取り直しません。地域設定で解除できます。")
                }
            }
        }
    }
}
