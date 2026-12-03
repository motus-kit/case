plugins {
  id("com.android.library") version "9.5.3" apply false
  id("org.jetbrains.kotlin.jvm") version "2.4.21" apply false
  id("org.jetbrains.kotlin.plugin.compose") version "2.4.21" apply false
}

subprojects {
  group = "com.motus-kit"
  // The same as VERSION in packages/core.
  version = "0.1.0"

// ./gradlew publish fills build/maven for Maven Central; signed when a key is given.
  plugins.withId("signing") {
    configure<PublishingExtension> {
      repositories { maven(rootDir.resolve("build/maven")) }
      publications.withType<MavenPublication>().configureEach {
        pom {
          name = project.name
          description = "case: component docs and screenshots, for agents and people"
          url = "https://github.com/motus-kit/case"
          scm { url = "https://github.com/motus-kit/case" }
          licenses { license { name = "MIT"; url = "https://opensource.org/license/mit" } }
        }
      }
    }
    configure<SigningExtension> {
      val key = providers.gradleProperty("signingKey").orNull
      isRequired = key != null
      if (key != null) useInMemoryPgpKeys(key, providers.gradleProperty("signingPassword").orNull)
      sign(extensions.getByType<PublishingExtension>().publications)
    }
  }
}
