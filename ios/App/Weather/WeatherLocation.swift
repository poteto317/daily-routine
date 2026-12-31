import CoreLocation
import MapKit

/// 利用者が現在地を選んだ時だけ作成する。許可が得られても継続的な測位は行わない。
@MainActor
final class WeatherLocation: NSObject, @preconcurrency CLLocationManagerDelegate {
    enum Action { case request, deny, locate }
    private let manager = CLLocationManager()
    private var result: CheckedContinuation<WeatherPoint, Error>?
    private var requested = false
    private var locating = false
    private var timeout: Task<Void, Never>?

    nonisolated static func action(for status: CLAuthorizationStatus) -> Action {
        switch status {
        case .notDetermined: .request
        case .authorizedAlways, .authorizedWhenInUse: .locate
        default: .deny
        }
    }

    nonisolated static func point(from location: CLLocation, now: Date) throws -> WeatherPoint {
        guard location.horizontalAccuracy >= 0, (0...600).contains(now.timeIntervalSince(location.timestamp))
        else { throw WeatherError.position }
        return try WeatherPoint(latitude: location.coordinate.latitude, longitude: location.coordinate.longitude)
    }

    func read() async throws -> WeatherPoint {
        try Task.checkCancellation()
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                result = continuation
                manager.desiredAccuracy = kCLLocationAccuracyReduced
                manager.delegate = self
                checkAuthorization()
            }
        } onCancel: {
            Task { @MainActor in self.finish(.failure(CancellationError())) }
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) { checkAuthorization() }

    private func checkAuthorization() {
        guard result != nil else { return }
        switch Self.action(for: manager.authorizationStatus) {
        case .request:
            guard !requested else { return }
            requested = true
            manager.requestWhenInUseAuthorization()
        case .deny:
            finish(.failure(WeatherError.permission))
        case .locate:
            guard !locating else { return }
            locating = true
            timeout = Task {
                do { try await Task.sleep(for: .seconds(10)) } catch { return }
                finish(.failure(WeatherError.timeout))
            }
            manager.requestLocation()
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard Self.action(for: manager.authorizationStatus) == .locate else {
            finish(.failure(WeatherError.permission))
            return
        }
        guard let location = locations.last else { finish(.failure(WeatherError.position)); return }
        finish(Result { try Self.point(from: location, now: Date()) })
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        finish(.failure((error as? CLError)?.code == .denied ? WeatherError.permission : WeatherError.position))
    }

    private func finish(_ outcome: Result<WeatherPoint, Error>) {
        guard let result else { return }
        self.result = nil
        timeout?.cancel()
        timeout = nil
        manager.delegate = nil
        manager.stopUpdatingLocation()
        result.resume(with: outcome)
    }

    static func city(_ point: WeatherPoint) async throws -> String? {
        try Task.checkCancellation()
        let location = CLLocation(latitude: point.latitude, longitude: point.longitude)
        let locale = Locale(identifier: "ja_JP")
        if #available(iOS 26.0, *) {
            guard let request = MKReverseGeocodingRequest(location: location) else { return nil }
            request.preferredLocale = locale
            return try await withTaskCancellationHandler {
                try Task.checkCancellation()
                let items = try await request.mapItems
                return items.first?.addressRepresentations?.cityName
            } onCancel: {
                Task { @MainActor in request.cancel() }
            }
        } else {
            let geocoder = CLGeocoder()
            return try await withTaskCancellationHandler {
                try Task.checkCancellation()
                let places = try await geocoder.reverseGeocodeLocation(location, preferredLocale: locale)
                return places.first?.locality ?? places.first?.subAdministrativeArea ?? places.first?.administrativeArea
            } onCancel: {
                Task { @MainActor in geocoder.cancelGeocode() }
            }
        }
    }
}
