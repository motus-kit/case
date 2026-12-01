import CaseKit
import SwiftUI

struct BannerDoc: CaseDoc {
  struct Props: Codable {
    /// What happened, in a few words.
    var title = "Sync paused"
    /// What to do about it.
    var message: String? = "Connect to Wi-Fi to upload 12 photos."
    /// `error` for what failed, `warning` for what will fail soon.
    var tone: Banner.Tone = .info
    /// Shows a close button.
    var dismissible = true
  }

  static let variants: [String: Props] = [
    "success": .init(title: "Backed up", message: nil, tone: .success, dismissible: false),
    "warning": .init(title: "Storage almost full", message: "Free up space or photos stop syncing.", tone: .warning),
    "error": .init(title: "Upload failed", message: "Check your connection and try again.", tone: .error),
    "long": .init(
      message: "Photos and videos wait on this phone until you connect to Wi-Fi. Turn on mobile data in Settings to upload now."
    ),
  ]

  func body(_ p: Props) -> some View {
    Banner(title: p.title, message: p.message, tone: p.tone, onDismiss: p.dismissible ? { caseAction("dismiss") } : nil)
      .frame(width: 340)
  }
}
