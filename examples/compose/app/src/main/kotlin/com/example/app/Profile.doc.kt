package com.example.app

import androidx.compose.runtime.Composable
import com.motuskit.casekit.CaseDoc

@CaseDoc
object ProfileDoc {
  data class Props(
    /** Full name; the first letter fills the circle. */
    val name: String = "Ada Lovelace",
    /** Hidden when empty. */
    val role: String? = "Engineer",
    /** A few words each. */
    val tags: List<String> = listOf("maths", "engines"),
  )

  val variants =
    mapOf(
      "bare" to Props(name = "Grace", role = null, tags = emptyList()),
      "many tags" to Props(tags = listOf("maths", "engines", "poetry", "music")),
    )

  @Composable
  fun Render(p: Props) {
    Profile(p.name, p.role, p.tags)
  }
}
