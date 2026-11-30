import SwiftUI

/// Who someone is, in one row.
struct Profile: View {
  let name: String
  var role: String?
  var tags: [String] = []

  var body: some View {
    HStack(spacing: 12) {
      Text(String(name.prefix(1)))
        .font(.title2.bold())
        .frame(width: 48, height: 48)
        .background(.indigo.opacity(0.15), in: Circle())
      VStack(alignment: .leading, spacing: 4) {
        Text(name).font(.headline)
        if let role { Text(role).font(.subheadline).foregroundStyle(.secondary) }
        if !tags.isEmpty {
          HStack {
            ForEach(tags, id: \.self) { tag in
              Text(tag)
                .font(.caption)
                .padding(.horizontal, 8)
                .padding(.vertical, 2)
                .background(.gray.opacity(0.15), in: Capsule())
            }
          }
        }
      }
    }
  }
}
