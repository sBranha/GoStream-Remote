plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// One version number for every kind, read from the Go program. TEST_PRO is only filled in for the tests; the real one starts blank.
val appVersion: String = Regex("const version = \"([0-9.]+)\"").find(rootProject.file("../main.go").readText())!!.groupValues[1]
val testPro: String = System.getenv("SLIDE_REMOTE_TEST_PRO") ?: ""
val v = appVersion.split(".").map { it.toInt() }

android {
    namespace = "com.techboothapps.slideremote"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.techboothapps.slideremote"
        minSdk = 26
        targetSdk = 34
        versionCode = v[0] * 10000 + v[1] * 100 + v[2]
        versionName = appVersion
        buildConfigField("String", "TEST_PRO", "\"$testPro\"")
    }
    buildFeatures { buildConfig = true }
    // The release key comes from the CI secret ANDROID_KEYSTORE_B64 and is never in the repo
    val ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
    val hasKey = !ksPath.isNullOrBlank() && file(ksPath).exists()
    signingConfigs {
        if (hasKey) create("release") {
            storeFile = file(ksPath!!)
            storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: "gostreamremote"
            keyPassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
        }
    }
    buildTypes {
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName(if (hasKey) "release" else "debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

// The same screens as the computers and iPads
val copyUi by tasks.registering(Sync::class) {
    from(rootProject.file("../ui"))
    into(layout.projectDirectory.dir("src/main/assets/ui"))
}
tasks.named("preBuild") { dependsOn(copyUi) }
