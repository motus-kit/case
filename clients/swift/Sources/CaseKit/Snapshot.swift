#if canImport(UIKit)
  import UIKit

  /// What the app's window shows in the rect: no status bar, no keyboard, no other app's banners.
  @MainActor
  func snapshot(_ q: CaseRPC.Snapshot) throws -> Data {
    let windows = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
    guard let window = windows.first(where: \.isKeyWindow) ?? windows.first else {
      throw RPCError(code: RPCError.capture, message: "the app has no window")
    }
    let scale = window.traitCollection.displayScale
    let area = CGRect(x: q.rect.x, y: q.rect.y, width: q.rect.width, height: q.rect.height)
    let pixels = area.applying(.init(scaleX: scale, y: scale)).integral
    let box = pixels.applying(.init(scaleX: 1 / scale, y: 1 / scale)).intersection(window.bounds)
    guard !box.isEmpty else {
      throw RPCError(code: RPCError.capture, message: "rendered off the screen")
    }
    let format = UIGraphicsImageRendererFormat()
    format.opaque = true
    format.preferredRange = .standard
    format.scale = min(scale, CGFloat(q.maxEdge) / max(box.width, box.height))
    let whole = CGRect(origin: .init(x: -box.minX, y: -box.minY), size: window.bounds.size)
    return UIGraphicsImageRenderer(size: box.size, format: format).pngData { _ in
      window.drawHierarchy(in: whole, afterScreenUpdates: true)
    }
  }
#endif
