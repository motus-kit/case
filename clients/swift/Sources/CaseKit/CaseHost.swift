import SwiftUI

/// Your docs to browse, and the screen case shoots: whole screen, debug builds, inside your components' environment.
public struct CaseHost: View {
  @StateObject private var model: CaseModel
  @Environment(\.displayScale) private var scale
  private let background: Color

  /// CasePlugin adds `CaseHost()`, which fills this in.
  public init(registry: CaseRegistry, background: Color = .white) {
    _model = StateObject(wrappedValue: CaseModel(registry))
    docs = registry.docs
    self.background = background
  }

  private let docs: [CaseEntry]

  public var body: some View {
    // Browsing stays underneath a shot, so going back keeps your place.
    ZStack {
      CaseBrowse(docs: docs, background: background, model: model)
        .accessibilityHidden(model.shown != nil)
      if model.shown != nil { stage }
    }
    .onAppear { model.scale = scale }
    .task { await model.run() }
  }

  /// The screen case shoots.
  private var stage: some View {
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
          .padding(.top, 72)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .ignoresSafeArea()
    // Light, as the background is: a shot doesn't change with the device's appearance.
    .environment(\.colorScheme, .light)
    .transaction {
      $0.animation = nil
      $0.disablesAnimations = true
    }
    .overlay(alignment: .bottomLeading) {
      Button("‹ Components") { model.back() }
        .padding(.horizontal, 20)
        .padding(.bottom, 40)
    }
    .onAppear {
      #if canImport(UIKit)
        UIView.setAnimationsEnabled(false)
      #endif
    }
    .onDisappear {
      #if canImport(UIKit)
        UIView.setAnimationsEnabled(true)
      #endif
    }
  }
}
