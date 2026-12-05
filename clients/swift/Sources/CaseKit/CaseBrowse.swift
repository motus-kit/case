import SwiftUI

/// The docs on the device, like the web viewer: a list, then a doc live with its variants.
struct CaseBrowse: View {
  let docs: [CaseEntry]
  let background: Color
  @ObservedObject var model: CaseModel
  @State private var find = ""

  var body: some View {
    NavigationStack {
      List {
        ForEach(sections, id: \.letter) { section in
          Section(section.letter) {
            ForEach(section.ids, id: \.self) { NavigationLink($0, value: $0) }
          }
        }
      }
      .overlay {
        if sections.isEmpty {
          Text(docs.isEmpty ? "No docs in this app." : "No component matches “\(find)”.")
            .foregroundStyle(.secondary)
        }
      }
      .searchable(text: $find, prompt: "Search \(docs.count) components")
      .navigationTitle("Components")
      .navigationDestination(for: String.self) { id in
        if let doc = docs.first(where: { $0.id == id }) {
          CasePage(doc: doc, background: background, model: model)
        }
      }
    }
  }

  private var sections: [(letter: String, ids: [String])] {
    let q = find.trimmingCharacters(in: .whitespaces).lowercased()
    let ids = Set(docs.map(\.id)).filter { q.isEmpty || $0.lowercased().contains(q) }.sorted()
    return Dictionary(grouping: ids) { $0.prefix(1).uppercased() }
      .sorted { $0.key < $1.key }
      .map { (letter: $0.key, ids: $0.value) }
  }
}

/// One doc as built into the app, with its variants and the actions it calls.
struct CasePage: View {
  let doc: CaseEntry
  let background: Color
  @ObservedObject var model: CaseModel
  @State private var variant = "default"

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 24) {
        if doc.variants.count > 1 {
          ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
              ForEach(doc.variants, id: \.self) { v in
                Button(v) { variant = v }
                  .buttonStyle(Chip(on: v == variant))
                  .accessibilityAddTraits(v == variant ? .isSelected : [])
              }
            }
            .padding(.horizontal, 20)
          }
        }
        // As a shot shows it: light, on the host's background.
        doc.preview(variant)
          .id(variant)
          .padding(12)
          .frame(maxWidth: .infinity)
          .background(background, in: RoundedRectangle(cornerRadius: 6))
          .environment(\.colorScheme, .light)
          .shadow(color: .black.opacity(0.12), radius: 16, y: 8)
          .padding(.vertical, 32)
          .padding(.horizontal, 12)
          .background(Color.primary.opacity(0.04))
        if !model.called.isEmpty {
          VStack(alignment: .leading, spacing: 6) {
            Text("Actions").font(.subheadline.weight(.semibold))
            ForEach(Array(model.called.enumerated()), id: \.offset) {
              Text($0.element).font(.subheadline.monospaced()).foregroundStyle(.secondary)
            }
          }
          .padding(.horizontal, 20)
        }
      }
      .padding(.bottom, 48)
    }
    .navigationTitle(doc.id)
    .onAppear { model.called = [] }
  }
}

private struct Chip: ButtonStyle {
  let on: Bool

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.subheadline)
      .padding(.horizontal, 14)
      .frame(height: 36)
      .foregroundStyle(on ? AnyShapeStyle(.background) : AnyShapeStyle(.primary))
      .background(on ? AnyShapeStyle(.primary) : AnyShapeStyle(.quaternary), in: Capsule())
      .opacity(configuration.isPressed ? 0.6 : 1)
  }
}
