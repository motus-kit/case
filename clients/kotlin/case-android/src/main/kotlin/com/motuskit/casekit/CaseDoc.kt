package com.motuskit.casekit

import androidx.compose.runtime.Composable

/** One component in `Name.doc.kt`: an object with `data class Props` (literals only), a `@Composable` taking one, and optional `variants`. */
@Target(AnnotationTarget.CLASS) @Retention(AnnotationRetention.SOURCE) annotation class CaseDoc

/** One doc as the app compiled it. */
class CaseEntry(
  internal val id: String,
  internal val path: String,
  internal val source: String,
  internal val read: (Node) -> @Composable () -> Unit,
)

/** What case-ksp writes at build time. `files`: each source around the docs, and its hash. */
class CaseRegistry(
  internal val url: String,
  internal val files: Map<String, String>,
  internal val docs: List<CaseEntry>,
)

/** Reports a click or any other callback to `casekit logs`. */
fun caseAction(name: String, vararg args: Any?) {
  CaseModel.current?.report(name, args.toList())
}
