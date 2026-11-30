plugins {
  id("org.jetbrains.kotlin.jvm")
  `maven-publish`
  signing
}

java { withSourcesJar(); withJavadocJar() }

kotlin { jvmToolchain(17) }

dependencies { implementation("com.google.devtools.ksp:symbol-processing-api:2.3.14") }

publishing.publications.create<MavenPublication>("maven") { afterEvaluate { from(components["java"]) } }
