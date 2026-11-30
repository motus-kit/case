import Foundation

/// Any JSON value.
enum JSON: Codable, Equatable, Sendable {
  case null
  case bool(Bool)
  case number(Double)
  case string(String)
  case array([JSON])
  case object([String: JSON])

  init(from decoder: Decoder) throws {
    let c = try decoder.singleValueContainer()
    if c.decodeNil() {
      self = .null
    } else if let v = try? c.decode(Bool.self) {
      self = .bool(v)
    } else if let v = try? c.decode(Double.self) {
      self = .number(v)
    } else if let v = try? c.decode(String.self) {
      self = .string(v)
    } else if let v = try? c.decode([JSON].self) {
      self = .array(v)
    } else {
      self = .object(try c.decode([String: JSON].self))
    }
  }

  func encode(to encoder: Encoder) throws {
    var c = encoder.singleValueContainer()
    switch self {
    case .null: try c.encodeNil()
    case .bool(let v): try c.encode(v)
    case .number(let v): try c.encode(v)
    case .string(let v): try c.encode(v)
    case .array(let v): try c.encode(v)
    case .object(let v): try c.encode(v)
    }
  }

  /// What another value is as JSON.
  init(of value: some Encodable) throws {
    self = try JSONDecoder().decode(JSON.self, from: JSONEncoder().encode(value))
  }

  func decode<T: Decodable>(_ type: T.Type = T.self) throws -> T {
    try JSONDecoder().decode(type, from: JSONEncoder().encode(self))
  }

  subscript(key: String) -> JSON? {
    if case .object(let o) = self { o[key] } else { nil }
  }

  var text: String? {
    if case .string(let s) = self { s } else { nil }
  }

  var int: Int? {
    if case .number(let n) = self { Int(exactly: n) } else { nil }
  }
}

extension DecodingError {
  /// Where and what, as the server words it: `ref.id: expected string`.
  var problem: String {
    switch self {
    case .typeMismatch(let type, let at): return "\(path(at.codingPath)): expected \(name(type))"
    case .valueNotFound(let type, let at): return "\(path(at.codingPath)): expected \(name(type))"
    case .keyNotFound(let key, let at): return "\(path(at.codingPath + [key])): missing"
    case .dataCorrupted(let at): return "\(path(at.codingPath)): \(at.debugDescription)"
    @unknown default: return localizedDescription
    }
  }

  private func path(_ keys: [any CodingKey]) -> String {
    keys.map { key in key.intValue.map { "[\($0)]" } ?? key.stringValue }
      .joined(separator: ".").replacingOccurrences(of: ".[", with: "[")
  }

  private func name(_ type: Any.Type) -> String {
    let name = "\(type)"
    if name.hasPrefix("Dictionary") { return "object" }
    if name.hasPrefix("Array") { return "array" }
    return ["Double": "number"][name] ?? name.lowercased()
  }
}
