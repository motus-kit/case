# Compose

`examples/compose` is a working setup. In short:

1. Add `debugImplementation` of `com.motus-kit:case-android` and `kspDebug` of `com.motus-kit:case-ksp`, with the KSP plugin.
2. Put a doc beside a composable:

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

3. Keep docs out of release builds:

   ```kotlin
   tasks.withType<KotlinCompile>().matching { "Release" in it.name }.configureEach { exclude("**/*.doc.kt") }
   ```

4. Show `CaseHost()` from `com.motuskit.casekit` as the whole screen of an activity in `src/debug`, inside your theme. Run it and `casekit shot --target android --all`.

The server finds devices with `adb` and forwards its port to them. Saved values need no rebuild, as with SwiftUI. Enum entries are written in lower camel case: `PRIMARY` and `Primary` are both `primary`.

## Try it

Needs JDK 17 and the Android SDK.

```sh
cd examples/compose
./gradlew :app:installDebug
adb shell am start -n com.example.app/.CaseActivity
casekit shot --target android --all
```
