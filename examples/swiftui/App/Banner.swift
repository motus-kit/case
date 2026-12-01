import SwiftUI

/// A message about the whole screen, at its top. Says what happened and what to do.
struct Banner: View {
  enum Tone: String, Codable { case info, success, warning, error }

  let title: String
  var message: String?
  var tone = Tone.info
  var onDismiss: (() -> Void)?

  var body: some View {
    HStack(alignment: .top, spacing: 12) {
      Image(systemName: symbol).foregroundStyle(color)
      VStack(alignment: .leading, spacing: 4) {
        Text(title).font(.headline)
        if let message { Text(message).font(.subheadline).foregroundStyle(.secondary) }
      }
      Spacer(minLength: 0)
      if let onDismiss {
        Button(action: onDismiss) { Image(systemName: "xmark") }.foregroundStyle(.secondary)
      }
    }
    .padding(14)
    .background(color.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
  }

  private var color: Color {
    switch tone {
    case .info: .blue
    case .success: .green
    case .warning: .orange
    case .error: .red
    }
  }

  private var symbol: String {
    switch tone {
    case .info: "info.circle.fill"
    case .success: "checkmark.circle.fill"
    case .warning: "exclamationmark.triangle.fill"
    case .error: "xmark.octagon.fill"
    }
  }
}
