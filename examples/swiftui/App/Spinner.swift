import SwiftUI

/// Something is on its way. `speed` is seconds a turn.
struct Spinner: View {
  let label: String
  var size: Double = 24
  var speed: Double = 0.8

  @State private var turning = false

  var body: some View {
    HStack(spacing: 10) {
      Circle()
        .trim(from: 0, to: 0.75)
        .stroke(.primary, style: StrokeStyle(lineWidth: max(2, size / 10), lineCap: .round))
        .frame(width: size, height: size)
        .rotationEffect(.degrees(turning ? 360 : 0))
        .animation(.linear(duration: speed).repeatForever(autoreverses: false), value: turning)
        .onAppear { turning = true }
      Text(label).foregroundStyle(.secondary)
    }
  }
}
