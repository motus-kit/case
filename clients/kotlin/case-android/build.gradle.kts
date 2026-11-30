plugins {
  id("com.android.library")
  id("org.jetbrains.kotlin.plugin.compose")
  `maven-publish`
  signing
}

android {
  namespace = "com.motuskit.casekit"
  compileSdk = 36
  defaultConfig { minSdk = 24 }
  publishing { singleVariant("release") { withSourcesJar(); withJavadocJar() } }
  // The fixtures every Peer is tested against.
  testOptions.unitTests.all { it.systemProperty("case.repo", rootDir.resolve("../..").path) }
}

kotlin { jvmToolchain(17) }

dependencies {
  implementation("androidx.compose.foundation:foundation:1.9.4")
  testImplementation("junit:junit:4.13.2")
  // Android's own is a stub in unit tests.
  testImplementation("org.json:json:20250517")
}

publishing.publications.create<MavenPublication>("maven") { afterEvaluate { from(components["release"]) } }
