import SwiftUI

/// The screen case shoots. Give it the whole screen, in debug builds, inside the environment your
/// components need.
public struct CaseHost: View {
  @StateObject private var model: CaseModel
  @Environment(\.displayScale) private var scale
  private let background: Color

  /// CasePlugin adds `CaseHost()`, which fills this in.
  public init(registry: CaseRegistry, background: Color = .white) {
    _model = StateObject(wrappedValue: CaseModel(registry))
    self.background = background
  }

  public var body: some View {
    ZStack(alignment: .topLeading) {
      background
      if let shown = model.shown {
        shown.view
          .frame(width: shown.width, alignment: .leading)
          .onGeometryChange(for: CaseModel.Placed.self) { [key = shown.key] in
            .init(key: key, rect: $0.frame(in: .global))
          } action: {
            model.placed = $0
          }
          .id(shown.key)
          .padding(.horizontal, shown.width == nil ? 16 : 0)
          // Below the status bar.
          .padding(.top, 72)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .ignoresSafeArea()
    .transaction {
      $0.animation = nil
      $0.disablesAnimations = true
    }
    .onAppear {
      model.scale = scale
      #if canImport(UIKit)
        UIView.setAnimationsEnabled(false)
      #endif
    }
    .onDisappear {
      #if canImport(UIKit)
        UIView.setAnimationsEnabled(true)
      #endif
    }
    .task { await model.run() }
  }
}
