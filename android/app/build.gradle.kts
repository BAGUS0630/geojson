plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val versionTag: String = providers.environmentVariable("VERSION_TAG").orNull
    ?: runCatching {
        providers.exec {
            commandLine("git", "describe", "--tags", "--abbrev=0", "--match", "v*")
            isIgnoreExitValue = true
        }.standardOutput.asText.get().trim()
    }.getOrNull().orEmpty().ifBlank { "v1.0.0" }

val (versionMajor, versionMinor, versionPatch) = Regex("""^v?(\d+)\.(\d+)\.(\d+)""")
    .find(versionTag)?.destructured?.toList()?.map { it.toInt() }
    ?: error("Invalid version tag '$versionTag', expected vMAJOR.MINOR.PATCH")

android {
    namespace = "com.bagus.jelajahkampus"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.bagus.jelajahkampus"
        minSdk = 24
        targetSdk = 36
        versionCode = versionMajor * 1_000_000 + versionMinor * 1_000 + versionPatch
        versionName = "$versionMajor.$versionMinor.$versionPatch"
    }

    signingConfigs {
        create("release") {
            val keystorePath = System.getenv("KEYSTORE_PATH") ?: "release.keystore"
            val keystoreFile = file(keystorePath)
            if (keystoreFile.exists()) {
                storeFile = keystoreFile
                storePassword = System.getenv("KEYSTORE_PASSWORD") ?: "jelajahkampus"
                keyAlias = System.getenv("KEY_ALIAS") ?: "jelajah"
                keyPassword = System.getenv("KEY_PASSWORD") ?: "jelajahkampus"
                enableV1Signing = true
                enableV2Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            val releaseKeystore = file(System.getenv("KEYSTORE_PATH") ?: "release.keystore")
            signingConfig = if (releaseKeystore.exists()) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
        debug {
            applicationIdSuffix = ".debug"
            isDebuggable = true
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.drawerlayout:drawerlayout:1.2.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("org.maplibre.gl:android-sdk:13.8.0")
}
