import SwiftUI

/// The main action of a screen.
struct PillButton: View {
  enum Style: String, Codable { case primary, secondary, danger }

  let title: String
  var style = Style.primary
  let action: () -> Void

  @Environment(\.isEnabled) private var enabled

  var body: some View {
    Button(action: action) {
      Text(title)
        .font(.headline)
        .padding(.horizontal, 20)
        .padding(.vertical, 12)
        .foregroundStyle(style == .secondary ? Color.primary : .white)
        .background(background, in: Capsule())
    }
    .opacity(enabled ? 1 : 0.4)
  }

  private var background: Color {
    switch style {
    case .primary: .indigo
    case .secondary: .gray.opacity(0.2)
    case .danger: .red
    }
  }
}
