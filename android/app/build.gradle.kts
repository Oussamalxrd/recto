import java.util.Properties

plugins { id("com.android.application") }

// One place for the version: web/js/version.js. "1.2" becomes code 10200, "1.2.3" 10203.
val web = rootProject.file("../web")
val version = Regex("'([0-9.]+)'").find(File(web, "js/version.js").readText())!!.groupValues[1]
val code = version.split(".").map(String::toInt).let { v -> v[0] * 10000 + v.getOrElse(1) { 0 } * 100 + v.getOrElse(2) { 0 } }

android {
    namespace = "com.oussama.recto"
    compileSdk = 36
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "com.oussama.recto"
        minSdk = 29
        targetSdk = 36
        versionCode = code
        versionName = version
        buildConfigField("boolean", "TRIAL", "false")
    }

    // Release key: keystore.properties next to settings.gradle.kts (gitignored), with
    // storeFile, storePassword, keyAlias, keyPassword. Android only installs an update
    // that is signed with the same key, so without it there is no release build.
    val keys = rootProject.file("keystore.properties")
    signingConfigs {
        if (keys.exists()) create("release") {
            val p = Properties().apply { keys.inputStream().use(::load) }
            storeFile = rootProject.file(p.getProperty("storeFile"))
            storePassword = p.getProperty("storePassword")
            keyAlias = p.getProperty("keyAlias")
            keyPassword = p.getProperty("keyPassword")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
        debug { signingConfig = signingConfigs.findByName("release") ?: signingConfig }
        // Recto Test: an app of its own next to Recto, for every automatic test on a phone
        create("trial") {
            initWith(getByName("debug"))
            applicationIdSuffix = ".test"
            buildConfigField("boolean", "TRIAL", "true")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { buildConfig = true }
    androidResources { noCompress += listOf("woff2", "epub") }
    lint { abortOnError = false; checkReleaseBuilds = false }
}

dependencies { implementation("com.google.android.gms:play-services-auth:22.0.0") }

// Recto Test stays on a phone and is installed over again and again, so each build counts higher than the one before: the
// minutes since 1970. Recto's own code comes from its version alone.
androidComponents {
    onVariants(selector().withBuildType("trial")) { v -> v.outputs.forEach { it.versionCode.set((System.currentTimeMillis() / 60_000).toInt()) } }
}

// the web app goes into the APK as assets/web
val copyWeb = tasks.register<Sync>("copyWeb") {
    from(web)
    into(layout.buildDirectory.dir("generated/webAssets/web"))
}
android.sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/webAssets"))
tasks.named("preBuild") { dependsOn(copyWeb) }

base.archivesName = "Recto-$version"
