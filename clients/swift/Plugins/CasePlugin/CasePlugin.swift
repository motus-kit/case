import Foundation
import PackagePlugin

@main
struct CasePlugin: BuildToolPlugin {
  func createBuildCommands(context: PluginContext, target: Target) throws -> [Command] {
    guard let module = target as? SourceModuleTarget else { return [] }
    return [
      try command(
        context.tool(named: "CaseGen").url, context.pluginWorkDirectoryURL,
        target.directoryURL, swift(module) + local(target.recursiveTargetDependencies))
    ]
  }
}

private func swift(_ module: any SourceModuleTarget) -> [URL] {
  module.sourceFiles(withSuffix: "swift").map(\.url)
}

/// Sources of packages on this Mac: a save there needs a rebuild too.
private func local(_ targets: [any Target]) -> [URL] {
  let own = targets.compactMap { $0 as? any SourceModuleTarget }.filter {
    $0.moduleName != "CaseKit" && !$0.directoryURL.path.contains("/checkouts/")
  }
  return own.flatMap(swift)
}

private func command(_ tool: URL, _ dir: URL, _ folder: URL, _ sources: [URL]) -> Command {
  let output = dir.appending(path: "CaseRegistry.swift")
  return .buildCommand(
    displayName: "Case registry", executable: tool,
    arguments: [output.path, folder.path] + sources.map(\.path),
    inputFiles: sources, outputFiles: [output])
}

#if canImport(XcodeProjectPlugin)
  import XcodeProjectPlugin

  extension CasePlugin: XcodeBuildToolPlugin {
    func createBuildCommands(context: XcodePluginContext, target: XcodeTarget) throws -> [Command] {
      let own = target.inputFiles.map(\.url).filter { $0.pathExtension == "swift" }
      let packages = target.dependencies.flatMap { d -> [any Target] in
        guard case .product(let p) = d else { return [] }
        return p.targets.flatMap { [$0] + $0.recursiveTargetDependencies }
      }
      return [
        try command(
          context.tool(named: "CaseGen").url, context.pluginWorkDirectoryURL,
          context.xcodeProject.directoryURL, own + local(packages))
      ]
    }
  }
#endif
