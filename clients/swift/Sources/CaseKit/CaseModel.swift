import SwiftUI

@MainActor
final class CaseModel: ObservableObject {
  struct Shown {
    let key: Int
    let view: AnyView
    let width: CGFloat?
    var dark = false
  }

  struct Placed: Equatable {
    let key: Int
    let rect: CGRect
  }

  static weak var current: CaseModel?

  @Published private(set) var shown: Shown?
  /// The latest callbacks, newest first, shown under a doc while browsing.
  @Published var called: [String] = []
  var scale = 1.0
  /// Set by the host after each layout, and late by a view that was just replaced.
  var placed: Placed?
  private let registry: CaseRegistry
  private var key = 0
  private var id = ""
  private var peer: Peer?

  init(_ registry: CaseRegistry) {
    self.registry = registry
  }

  func run() async {
    Self.current = self
    guard let url = URL(string: registry.url.replacingOccurrences(of: "http", with: "ws") + "/rpc")
    else { return print("case: bad url \(registry.url)") }
    var delay = 0.1
    while !Task.isCancelled {
      if await connect(url) { delay = 0.1 }
      try? await Task.sleep(nanoseconds: UInt64(delay * 1e9))
      delay = min(delay * 2, 2)
    }
  }

  private func connect(_ url: URL) async -> Bool {
    var receive: ((String) -> Void)?
    let socket = Socket(url) { receive?($0) }
    let peer = Peer(send: { socket.send($0) }, bytes: { socket.send($0) })
    receive = { text in Task { await peer.receive(text) } }
    peer.on(CaseRPC.Render.self) { [weak self] in
      guard let self else { throw CancellationError() }
      return try await self.render($0)
    }
    #if canImport(UIKit)
      peer.on(CaseRPC.Snapshot.self) { try await snapshot($0) }
    #endif
    defer {
      peer.close()
      socket.close()
      self.peer = nil
    }
    return await withTaskCancellationHandler {
      do {
        try await socket.open()
        let docs = Dictionary(registry.docs.map { ($0.path, $0.source) }) { a, _ in a }
        _ = try await peer.call(
          CaseRPC.ClientHello(
            target: .ios, role: .capture, rev: "", protocol: CaseRPC.protocolVersion,
            files: registry.files, docs: docs))
      } catch {
        return false
      }
      self.peer = peer
      await socket.wait()
      return true
    } onCancel: {
      Task { @MainActor in socket.close() }
    }
  }

  /// Back to browsing from the last shot.
  func back() { shown = nil }

  func report(_ name: String, _ args: [JSON]) {
    called = Array((["\(name)(\(args.isEmpty ? "" : "…"))"] + called).prefix(5))
    peer?.notify(CaseRPC.ClientAction(ref: .init(id: id), name: name, args: args))
  }

  private func render(_ q: CaseRPC.Render) async throws -> CaseRPC.RenderResult {
    #if canImport(UIKit)
      // It still answers for some seconds, and the screen is another app's.
      if UIApplication.shared.applicationState == .background {
        throw RPCError(code: RPCError.renderThrew, message: "the app is not in front")
      }
    #endif
    id = q.ref.id
    let start = Date()
    var error: CaseRPC.RenderError?
    var view = AnyView(EmptyView())
    do {
      guard let doc = registry.docs.first(where: { $0.id == q.ref.id }) else {
        throw RPCError(code: 0, message: "no doc \(q.ref.id) in this app; rebuild the app")
      }
      view = try doc.view(.object(q.props ?? [:]))
    } catch let e as DecodingError {
      error = .init(message: "props \(e.problem)")
    } catch let e as RPCError {
      error = .init(message: e.message)
    } catch let e {
      error = .init(message: "\(e)")
    }
    #if canImport(UIKit)
      _ = reading
    #endif
    key += 1
    shown = Shown(key: key, view: view, width: q.width.map { CGFloat($0) }, dark: q.appearance == .dark)
    await settle()
    let r = rect ?? .zero
    var tree: String?
    #if canImport(UIKit)
      if error == nil { tree = accessibilityTree(in: r) }
    #endif
    return .init(
      rect: .init(x: r.minX, y: r.minY, width: r.width, height: r.height), scale: scale, rev: "",
      settle: Int(Date().timeIntervalSince(start) * 1000), error: error, tree: tree)
  }

  private var rect: CGRect? { placed?.key == key ? placed?.rect : nil }

  /// Two frames in the same place. Something that never stops moving is shot anyway.
  private func settle() async {
    var last = rect
    var still = 0
    for _ in 0..<60 where still < 2 {
      await nextFrame()
      still = rect != nil && rect == last ? still + 1 : 0
      last = rect
    }
  }
}

#if canImport(UIKit)
  @MainActor
  private final class Frame {
    private var done: (() -> Void)?
    private var link: CADisplayLink?

    init(_ done: @escaping () -> Void) {
      self.done = done
      link = CADisplayLink(target: self, selector: #selector(tick))
      link?.add(to: .main, forMode: .common)
    }

    @objc private func tick() {
      link?.invalidate()
      done?()
      done = nil
    }
  }

  @MainActor
  private func nextFrame() async {
    // The link holds its target until it is invalidated.
    await withCheckedContinuation { c in _ = Frame { c.resume() } }
  }
#else
  private func nextFrame() async {
    try? await Task.sleep(nanoseconds: 16_000_000)
  }
#endif
