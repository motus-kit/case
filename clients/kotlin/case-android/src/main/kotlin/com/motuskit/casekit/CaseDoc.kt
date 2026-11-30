package com.motuskit.casekit

import androidx.compose.runtime.Composable

/**
 * Shows one component. The file is `Name.doc.kt`, and `Name` is its id unless it has a `val id`.
 *
 * It is an object with a `data class Props`, a `@Composable` function that takes one, and maybe
 * `val variants = mapOf("name" to Props(…))`. Props hold literals only: the server reads them from
 * the source and sends them to the app.
 */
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
