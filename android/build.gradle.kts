plugins {
    id("com.android.application") version "8.13.2" apply false
}

// On Windows the output goes to %LOCALAPPDATA%\recto-build, not beside the code. A folder that Google Drive or another backup
// program mirrors gets its read-only mark some seconds after it was made, in the middle of a build too, and then Java can't
// delete it. RECTO_BUILD names another place; tools/release.cjs asks for the same two.
val out: String? = System.getenv("RECTO_BUILD") ?: System.getenv("LOCALAPPDATA")?.let { "$it/recto-build" }
if (out != null) allprojects { layout.buildDirectory = File(out, if (this == rootProject) "root" else name) }
