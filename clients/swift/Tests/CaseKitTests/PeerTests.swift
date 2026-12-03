import XCTest

@testable import CaseKit

@MainActor
final class PeerTests: XCTestCase {
  struct Status: CaseCall {
    typealias Result = JSON
    static let method = "server.status"
  }
  struct Shoot: CaseCall {
    typealias Result = JSON
    static let method = "shot.capture"
    var refs: [String]
    var targets: [String]?
    var width: Double?
  }
  struct SetProps: CaseCall {
    typealias Result = JSON
    static let method = "props.set"
    var ref: CaseRPC.DocRef
    var props: [String: JSON]?
  }

  /// The same messages, with the same answers, as every other peer.
  func testFixtures() async throws {
    let repo = URL(filePath: #filePath).appending(path: "../../../../..").standardized
    let golden = repo.appending(path: "packages/core/src/golden/fixtures.golden")
    for line in try String(contentsOf: golden, encoding: .utf8).split(separator: "\n") {
      let parts = line.components(separatedBy: " → ")
      let file = repo.appending(path: "fixtures/rpc/\(parts[0])")
      let fixture = try JSONDecoder().decode(JSON.self, from: Data(contentsOf: file))
      let message = try XCTUnwrap(fixture["message"])
      var sent: [String] = []
      let peer = Peer { sent.append($0) }
      answer(peer, Status.self)
      answer(peer, Shoot.self)
      answer(peer, SetProps.self)
      answer(peer, CaseRPC.ClientHello.self)
      answer(peer, CaseRPC.Render.self)
      answer(peer, CaseRPC.Snapshot.self)
      await peer.receive(String(decoding: try JSONEncoder().encode(message), as: UTF8.self))
      let want = parts[1] == "-" ? [] : [try json(parts[1])]
      XCTAssertEqual(try sent.map(json), want, parts[0])
    }
  }

  func testBytes() async {
    var frames: [Data] = []
    var sent: [String] = []
    let peer = Peer(send: { sent.append($0) }, bytes: { frames.append($0) })
    peer.on(CaseRPC.Snapshot.self) { _ in Data([9, 8]) }
    let rect = #"{"x":0,"y":0,"width":1,"height":1}"#
    await peer.receive(
      #"{"v":1,"id":258,"method":"snapshot","params":{"rect":\#(rect),"maxEdge":9}}"#)
    XCTAssertEqual(frames, [Data([0, 0, 1, 2, 9, 8])])
    XCTAssertTrue(sent.first?.contains(#""$bin":258"#) == true, sent.first ?? "")
  }

  private func answer<C: CaseCall>(_ peer: Peer, _: C.Type) {
    peer.on(C.method) {
      let _: C = try $0.decode()
      return .object(["ok": .bool(true)])
    }
  }

  private func json(_ text: String) throws -> JSON {
    try JSONDecoder().decode(JSON.self, from: Data(text.utf8))
  }

  func testCall() async throws {
    var other: Peer?
    let peer = Peer { text in Task { await other?.receive(text) } }
    other = Peer { text in Task { await peer.receive(text) } }
    other?.on(CaseRPC.Render.self) {
      if $0.ref.id == "bad" { throw RPCError(code: -32005, message: "no") }
      return .init(rect: .init(x: 1, y: 2, width: 3.5, height: 4), scale: 3, rev: "", settle: 5)
    }
    let r = try await peer.call(CaseRPC.Render(ref: .init(id: "Button")))
    XCTAssertEqual(r.rect.width, 3.5)
    XCTAssertEqual(r.settle, 5)
    let bad = await error { _ = try await peer.call(CaseRPC.Render(ref: .init(id: "bad"))) }
    XCTAssertEqual(bad?.code, -32005)
    let none = Peer { _ in }
    let late = await error { _ = try await none.call(CaseRPC.Render(ref: .init(id: "x")), seconds: 0.01) }
    XCTAssertEqual(late?.code, RPCError.timeout)
    none.close()
    let closed = await error { _ = try await none.call(CaseRPC.Render(ref: .init(id: "x"))) }
    XCTAssertEqual(closed?.code, RPCError.noClient)
  }

  private func error(_ f: () async throws -> Void) async -> RPCError? {
    do { try await f() } catch { return error as? RPCError }
    return nil
  }

  func testNotJSON() async {
    var sent: [String] = []
    await Peer { sent.append($0) }.receive("{")
    XCTAssertTrue(sent.first?.contains("-32700") == true)
  }
}
