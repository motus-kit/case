import CaseKit
import SwiftUI

struct SpinnerDoc: CaseDoc {
  struct Props: Codable {
    /// What is being waited for.
    var label = "Loading"
    /// Width of the ring, in points.
    var size = 24.0
    /// Seconds a turn.
    var speed = 0.8
  }

  static let variants: [String: Props] = [
    "large": .init(label: "Syncing photos", size: 48),
    "slow": .init(label: "Waiting", speed: 2.4),
  ]

  func body(_ p: Props) -> some View {
    Spinner(label: p.label, size: p.size, speed: p.speed)
  }
}
