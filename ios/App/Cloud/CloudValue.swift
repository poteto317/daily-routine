import Foundation

enum CloudValue {
    static func fields(_ value: J) throws -> [String: Any] {
        guard case .object(let fields) = value else { throw CloudError.invalidData }
        return try fields.mapValues(foundation)
    }

    static func foundation(_ value: J) throws -> Any {
        switch value {
        case .null: NSNull()
        case .bool(let flag): flag
        case .int(let number): number
        case .double(let number) where number.isFinite: number
        case .double: throw CloudError.invalidData
        case .string(let text): text
        case .array(let elements): try elements.map(foundation)
        case .object(let fields): try fields.mapValues(foundation)
        }
    }

    static func json(_ value: Any) throws -> J {
        switch value {
        case is NSNull: return .null
        case let string as String: return .string(string)
        case let number as NSNumber:
            if CFGetTypeID(number) == CFBooleanGetTypeID() { return .bool(number.boolValue) }
            if let integer = Int(exactly: number) { return .int(integer) }
            guard number.doubleValue.isFinite else { throw CloudError.invalidData }
            return .double(number.doubleValue)
        case let elements as [Any]: return .array(try elements.map(json))
        case let fields as [String: Any]: return .object(try fields.mapValues(json))
        default: throw CloudError.invalidData
        }
    }
}
