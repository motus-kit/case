import org.jetbrains.kotlin.gradle.tasks.KotlinCompile

plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.plugin.compose")
  id("com.google.devtools.ksp")
}

android {
  namespace = "com.example.app"
  compileSdk = 36
  defaultConfig {
    minSdk = 24
    targetSdk = 36
  }
}

kotlin { jvmToolchain(17) }

// Docs stay out of what ships.
tasks.withType<KotlinCompile>().matching { "Release" in it.name }.configureEach { exclude("**/*.doc.kt") }

dependencies {
  implementation(platform("androidx.compose:compose-bom:2026.04.01"))
  implementation("androidx.compose.foundation:foundation")
  implementation("androidx.activity:activity-compose:1.13.0")
  debugImplementation("com.motus-kit:case-android:0.0.0")
  kspDebug("com.motus-kit:case-ksp:0.0.0")
}
