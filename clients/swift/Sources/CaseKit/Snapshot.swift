#if canImport(UIKit)
  import ImageIO
  import UIKit
  import UniformTypeIdentifiers

  /// What the app's window shows in the rect: no status bar, no keyboard, no other app's banners.
  /// Drawn on the main actor; made a PNG off it, so the app's next frame doesn't wait.
  @MainActor
  func snapshot(_ q: CaseRPC.Snapshot) async throws -> Data {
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
    let image = UIGraphicsImageRenderer(size: box.size, format: format).image { _ in
      window.drawHierarchy(in: whole, afterScreenUpdates: true)
    }
    guard let pixels = image.cgImage else {
      throw RPCError(code: RPCError.capture, message: "the picture has no pixels")
    }
    return try await Task.detached(priority: .userInitiated) { try png(pixels) }.value
  }

  private func png(_ image: CGImage) throws -> Data {
    let out = NSMutableData()
    guard
      let to = CGImageDestinationCreateWithData(out, UTType.png.identifier as CFString, 1, nil)
    else { throw RPCError(code: RPCError.capture, message: "can't write a PNG") }
    CGImageDestinationAddImage(to, image, nil)
    guard CGImageDestinationFinalize(to) else {
      throw RPCError(code: RPCError.capture, message: "can't write a PNG")
    }
    return out as Data
  }
#endif
