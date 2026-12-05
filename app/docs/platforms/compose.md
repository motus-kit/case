---
folder: Platforms
order: 4
---

# Compose

> All of this is in the [case skill](#/d/docs/guides/agents.md) too. `npx casekit skill` teaches it to your coding agent.

Add `debugImplementation` of `com.motus-kit:case-android` and `kspDebug` of `com.motus-kit:case-ksp`. Then a doc beside a composable:

```kotlin
// PillButton.doc.kt
@CaseDoc
object PillButtonDoc {
  data class Props(val title: String = "Save", val enabled: Boolean = true)

  val variants = mapOf("disabled" to Props(enabled = false))

  @Composable
  fun Render(p: Props) {
    PillButton(p.title, enabled = p.enabled) {}
  }
}
```

Show `CaseHost()` as the whole screen of a debug activity, inside your theme, then run `casekit shot --target android --all`. The server finds devices with `adb`.
