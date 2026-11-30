import Foundation
import Network

/// A WebSocket through Network.framework: App Transport Security blocks ws:// in URLSession.
@MainActor
final class Socket {
  private let connection: NWConnection
  private let onText: (String) -> Void
  private var opened: CheckedContinuation<Void, Error>?
  private var ended: CheckedContinuation<Void, Never>?
  private var over = false

  init(_ url: URL, onText: @escaping (String) -> Void) {
    let options = NWProtocolWebSocket.Options()
    options.autoReplyPing = true
    let parameters = NWParameters.tcp
    parameters.defaultProtocolStack.applicationProtocols.insert(options, at: 0)
    connection = NWConnection(to: .url(url), using: parameters)
    self.onText = onText
  }

  func open() async throws {
    connection.stateUpdateHandler = { [weak self] state in
      MainActor.assumeIsolated { self?.changed(state) }
    }
    try await withCheckedThrowingContinuation {
      opened = $0
      connection.start(queue: .main)
    }
    read()
  }

  /// Returns when the other end is gone.
  func wait() async {
    if over { return }
    await withCheckedContinuation { ended = $0 }
  }

  func send(_ text: String) { send(Data(text.utf8), .text) }

  func send(_ data: Data) { send(data, .binary) }

  private func send(_ data: Data, _ opcode: NWProtocolWebSocket.Opcode) {
    let metadata = NWProtocolWebSocket.Metadata(opcode: opcode)
    let context = NWConnection.ContentContext(identifier: "message", metadata: [metadata])
    connection.send(content: data, contentContext: context, completion: .idempotent)
  }

  func close() {
    over = true
    connection.cancel()
    opened?.resume(throwing: CancellationError())
    opened = nil
    ended?.resume()
    ended = nil
  }

  private func changed(_ state: NWConnection.State) {
    switch state {
    case .ready:
      opened?.resume()
      opened = nil
    // Waiting is a refused connection: no server yet.
    case .waiting, .failed, .cancelled: close()
    default: break
    }
  }

  private func read() {
    connection.receiveMessage { [weak self] data, context, _, error in
      MainActor.assumeIsolated {
        guard let self, !self.over else { return }
        let name = NWProtocolWebSocket.definition
        let meta = context?.protocolMetadata(definition: name) as? NWProtocolWebSocket.Metadata
        if error != nil || meta?.opcode == .close || meta == nil { return self.close() }
        if let data, meta?.opcode == .text { self.onText(String(decoding: data, as: UTF8.self)) }
        self.read()
      }
    }
  }
}
