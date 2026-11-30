package com.motuskit.casekit.ksp

import com.google.devtools.ksp.closestClassDeclaration
import com.google.devtools.ksp.getDeclaredFunctions
import com.google.devtools.ksp.getDeclaredProperties
import com.google.devtools.ksp.processing.Dependencies
import com.google.devtools.ksp.processing.Resolver
import com.google.devtools.ksp.processing.SymbolProcessor
import com.google.devtools.ksp.processing.SymbolProcessorEnvironment
import com.google.devtools.ksp.processing.SymbolProcessorProvider
import com.google.devtools.ksp.symbol.ClassKind
import com.google.devtools.ksp.symbol.KSAnnotated
import com.google.devtools.ksp.symbol.KSClassDeclaration
import com.google.devtools.ksp.symbol.KSFile
import java.io.File
import java.security.MessageDigest

class CaseProcessorProvider : SymbolProcessorProvider {
  override fun create(environment: SymbolProcessorEnvironment) = CaseProcessor(environment)
}

/** Writes the registry of a module's docs. */
class CaseProcessor(private val env: SymbolProcessorEnvironment) : SymbolProcessor {
  private var done = false

  override fun process(resolver: Resolver): List<KSAnnotated> {
    // Later rounds see what was generated.
    if (done) return emptyList()
    done = true
    val files = resolver.getAllFiles().toList()
    val docs =
      resolver.getSymbolsWithAnnotation("com.motuskit.casekit.CaseDoc").filterIsInstance<KSClassDeclaration>()
    val start = files.firstOrNull { "/build/" !in it.filePath } ?: return emptyList()
    val root = projectRoot(File(start.filePath).canonicalFile.parentFile)
    val readers = Readers(env.logger)
    val entries = docs.sortedBy { it.containingFile?.filePath }.mapNotNull { entry(it, root, readers) }.toList()
    val text = registry(root, files.filter { !isDoc(it) }, entries, readers)
    val all = Dependencies(aggregating = true, *files.toTypedArray())
    env.codeGenerator.createNewFile(all, "com.motuskit.casekit", "CaseRegistryGen").use {
      it.write(text.toByteArray())
    }
    return emptyList()
  }

  private fun isDoc(f: KSFile) = f.fileName.endsWith(".doc.kt")

  private fun entry(doc: KSClassDeclaration, root: File, readers: Readers): String? {
    val file = doc.containingFile ?: return null
    fun wrong(why: String): String? {
      env.logger.error("${doc.simpleName.asString()} $why", doc)
      return null
    }
    if (!isDoc(file)) return wrong("belongs in a file named *.doc.kt")
    if (doc.classKind != ClassKind.OBJECT) return wrong("must be an object")
    val props =
      doc.declarations.filterIsInstance<KSClassDeclaration>().find { it.simpleName.asString() == "Props" }
        ?: return wrong("has no data class Props")
    val render =
      doc.getDeclaredFunctions().find { f ->
        f.annotations.any { it.shortName.asString() == "Composable" } &&
          f.parameters.singleOrNull()?.type?.resolve()?.declaration?.closestClassDeclaration() == props
      } ?: return wrong("has no @Composable function that takes Props")
    val name = doc.qualifiedName?.asString() ?: return wrong("has no name")
    val hasId = doc.getDeclaredProperties().any { it.simpleName.asString() == "id" }
    val id = if (hasId) "$name.id" else literal(file.fileName.removeSuffix(".doc.kt"))
    val path = path(File(file.filePath), root)
    val source = literal(File(file.filePath).readText())
    val call = "$name.${render.simpleName.asString()}(p)"
    val reader = readers.of(props) ?: return null
    return """CaseEntry($id, ${literal(path)}, $source) {
    val p = $reader(it)
    ({ $call })
  }"""
  }

  private fun registry(root: File, files: List<KSFile>, entries: List<String>, readers: Readers): String {
    val lines =
      files
        .map { File(it.filePath) }
        .filter { "/build/" !in it.path }
        .map { "${path(it, root)}\n${hash(it)}" }
        .sorted()
    // One function each, and text rather than pairs: a method holds 64 kB.
    val parts = lines.chunked(200).mapIndexed { i, l -> "private fun files$i() = ${literal(l.joinToString("\n"))}" }
    val docs = entries.mapIndexed { i, e -> "private fun doc$i() = $e" }
    val url = literal("http://127.0.0.1:${autoPort(root.path)}")
    return """// Written by case. Do not edit.
package com.motuskit.casekit

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color

@Composable
internal fun CaseHost(url: String = $url, background: Color = Color.White) {
  val registry = remember(url) { CaseRegistry(url, files(), docs()) }
  CaseHost(registry, background)
}

private fun files(): Map<String, String> =
  listOf<String>(${parts.indices.joinToString { "files$it()" }})
    .flatMap { it.split("\n").chunked(2) }
    .associate { (path, hash) -> path to hash }

private fun docs(): List<CaseEntry> = listOf(${docs.indices.joinToString { "doc$it()" }})

${(parts + docs + readers.written).joinToString("\n\n")}
"""
  }
}

private fun path(file: File, root: File): String =
  file.canonicalFile.path.removePrefix("${root.path}/")

private fun hash(file: File): String =
  MessageDigest.getInstance("SHA-256").digest(file.readBytes()).joinToString("") { "%02x".format(it) }.take(12)

/** The nearest folder with a case config, or the one we started from. */
private fun projectRoot(start: File): File =
  generateSequence(start) { it.parentFile }.find { dir ->
    listOf("case.config.tsx", "case.config.ts").any { File(dir, it).exists() }
  } ?: start

/** As the server picks it (packages/server/src/config.ts). */
internal fun autoPort(root: String): Long {
  var h = 5381u
  for (c in root) h = (h * 33u) xor c.code.toUInt()
  return 41000L + (h % 1000u).toLong()
}

internal fun literal(s: String): String =
  s.map { c ->
      when {
        c in "\\\"$" -> "\\$c"
        c == '\n' -> "\\n"
        c.code < 32 -> "\\u%04x".format(c.code)
        else -> "$c"
      }
    }
    .joinToString("", "\"", "\"")
