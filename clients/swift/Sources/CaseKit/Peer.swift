import Foundation

protocol CaseCall: Codable, Sendable {
  associatedtype Result: Codable & Sendable
  static var method: String { get }
}

protocol CaseNote: Codable, Sendable {
  static var method: String { get }
}

struct RPCError: Error, Codable {
  static let unknownMethod = -32601
  static let invalidParams = -32602
  static let internalError = -32603
  static let parse = -32700
  static let noClient = -32001
  static let renderThrew = -32007
  static let capture = -32009
  static let timeout = -32003

  var code: Int
  var message: String
}

/// One end of a JSON-RPC 2.0 socket.
@MainActor
final class Peer {
  typealias Handler = @MainActor (JSON) async throws -> JSON

  private let send: (String) -> Void
  private let sendBytes: (Data) -> Void
  /// Answers that are bytes.
  private var binary: [String: @MainActor (JSON) async throws -> Data] = [:]
  private var handlers: [String: Handler] = [:]
  private var pending: [Int: CheckedContinuation<JSON, Error>] = [:]
  private var next = 1
  private var closed = false

  init(send: @escaping (String) -> Void, bytes: @escaping (Data) -> Void = { _ in }) {
    self.send = send
    sendBytes = bytes
  }

  func on(_ method: String, _ handler: @escaping Handler) {
    handlers[method] = handler
  }

  func on<C: CaseCall>(_: C.Type, _ handler: @escaping @MainActor (C) async throws -> C.Result) {
    on(C.method) { try await JSON(of: handler($0.decode())) }
  }

  func on<C: CaseCall>(_: C.Type, _ handler: @escaping @MainActor (C) async throws -> Data)
  where C.Result == Data {
    binary[C.method] = { try await handler($0.decode()) }
  }

  func call<C: CaseCall>(_ call: C, seconds: Double = 10) async throws -> C.Result {
    if closed { throw RPCError(code: RPCError.noClient, message: "connection closed") }
    let id = next
    next += 1
    let text = try message(C.method, call, id: id)
    let late = Task {
      try await Task.sleep(nanoseconds: UInt64(seconds * 1e9))
      settle(id, .failure(RPCError(code: RPCError.timeout, message: "\(C.method) timed out")))
    }
    defer { late.cancel() }
    let reply = try await withCheckedThrowingContinuation {
      pending[id] = $0
      send(text)
    }
    return try reply.decode()
  }

  func notify(_ note: some CaseNote) {
    if let text = try? message(type(of: note).method, note, id: nil) { send(text) }
  }

  func receive(_ text: String) async {
    guard let msg = try? JSONDecoder().decode(JSON.self, from: Data(text.utf8)) else {
      return reply(nil, error: RPCError(code: RPCError.parse, message: "not JSON"))
    }
    let id = msg["id"]?.int
    guard let method = msg["method"]?.text else {
      guard let id else { return }
      if let error = msg["error"], let e = try? error.decode(RPCError.self) {
        settle(id, .failure(e))
      } else {
        settle(id, .success(msg["result"] ?? .null))
      }
      return
    }
    do {
      let params = msg["params"] ?? .object([:])
      let result: JSON
      do {
        if let handler = binary[method] {
          let data = try await handler(params)
          // The id, then the bytes, ahead of the reply that names them.
          let n = UInt32(truncatingIfNeeded: id ?? 0)
          sendBytes(withUnsafeBytes(of: n.bigEndian) { Data($0) } + data)
          result = .object(["$bin": .number(Double(n))])
        } else if let handler = handlers[method] {
          result = try await handler(params)
        } else {
          throw RPCError(code: RPCError.unknownMethod, message: "unknown method \(method)")
        }
      } catch let e as DecodingError {
        throw RPCError(code: RPCError.invalidParams, message: "\(method) \(e.problem)")
      }
      if let id { write(["id": .number(Double(id)), "result": result]) }
    } catch {
      let e = error as? RPCError
      if id != nil { reply(id, error: e ?? RPCError(code: RPCError.internalError, message: "\(error)")) }
    }
  }

  func close() {
    closed = true
    for id in pending.keys {
      settle(id, .failure(RPCError(code: RPCError.noClient, message: "connection closed")))
    }
  }

  private func settle(_ id: Int, _ result: Result<JSON, Error>) {
    pending.removeValue(forKey: id)?.resume(with: result)
  }

  private func reply(_ id: Int?, error: RPCError) {
    let json: JSON = .object(["code": .number(Double(error.code)), "message": .string(error.message)])
    write(["id": id.map { .number(Double($0)) } ?? .null, "error": json])
  }

  private func write(_ fields: [String: JSON]) {
    if let text = try? encode(fields) { send(text) }
  }

  private func message(_ method: String, _ params: some Encodable, id: Int?) throws -> String {
    var fields: [String: JSON] = ["method": .string(method), "params": try JSON(of: params)]
    if let id { fields["id"] = .number(Double(id)) }
    return try encode(fields)
  }

  private func encode(_ fields: [String: JSON]) throws -> String {
    let all = fields.merging(["jsonrpc": .string("2.0")]) { a, _ in a }
    return String(decoding: try JSONEncoder().encode(all), as: UTF8.self)
  }
}
