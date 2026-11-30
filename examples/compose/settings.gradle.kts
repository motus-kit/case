pluginManagement {
  repositories {
    google()
    mavenCentral()
    gradlePluginPortal()
  }
}

dependencyResolutionManagement {
  repositories {
    google()
    mavenCentral()
  }
}

// The client as it is in this repo. A project of its own takes it from Maven.
includeBuild("../../clients/kotlin")

include(":app")
