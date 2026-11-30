package com.example.app

import androidx.compose.runtime.Composable
import com.motuskit.casekit.CaseDoc

@CaseDoc
object ProfileDoc {
  data class Props(
    val name: String = "Ada Lovelace",
    val role: String? = "Engineer",
    val tags: List<String> = listOf("maths", "engines"),
  )

  val variants = mapOf("bare" to Props(name = "Grace", role = null, tags = emptyList()))

  @Composable
  fun Render(p: Props) {
    Profile(p.name, p.role, p.tags)
  }
}
