import groovy.json.JsonSlurper
import com.google.gms.googleservices.GoogleServicesPlugin.MissingGoogleServicesStrategy

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("com.google.gms.google-services")
}

val releaseInfo = JsonSlurper().parse(rootProject.file("../public/android-version.json")) as Map<*, *>

// Windows on ARM の Robolectric は x64 のテスト用 JVM を必要とする。
val testJavaHome = providers.environmentVariable("ROBOLECTRIC_JAVA_HOME").orNull
    ?: if (System.getProperty("os.name").startsWith("Windows") && System.getProperty("os.arch") == "aarch64") {
        File(System.getenv("ProgramFiles"), "Android/Android Studio/jbr").takeIf { it.isDirectory }?.path
    } else null
tasks.withType<Test>().configureEach {
    testJavaHome?.let { home ->
        executable = file("$home/bin/java.exe").takeIf { it.isFile }?.absolutePath
            ?: file("$home/bin/java").absolutePath
    }
    jvmArgs("--enable-native-access=ALL-UNNAMED")
}

// Firebase の設定は配布用ビルドだけに与える。開発用の APK は認証先を持たない。
googleServices {
    missingGoogleServicesStrategy = MissingGoogleServicesStrategy.IGNORE
}

val releaseConfig = layout.projectDirectory.file("src/release/google-services.json")
val verifyReleaseConfig = tasks.register("verifyReleaseConfig") {
    doLast {
        check(releaseConfig.asFile.isFile) {
            "配布用の Firebase 設定がありません。android/README.md を確認してください。"
        }
    }
}
tasks.matching { it.name == "preReleaseBuild" }.configureEach { dependsOn(verifyReleaseConfig) }

android {
    namespace = "io.github.poteto317.dailyroutine"
    compileSdk { version = release(37) { minorApiLevel = 1 } }
    defaultConfig {
        applicationId = "io.github.poteto317.dailyroutine"
        minSdk = 26
        targetSdk = 37
        versionCode = (releaseInfo["versionCode"] as Number).toInt()
        versionName = releaseInfo["versionName"] as String
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("boolean", "BUG_REPORT_IMAGES_ENABLED", "false")
        buildConfigField("boolean", "FCM_ROUTINES_ENABLED", "false")
    }
    buildTypes {
        debug { applicationIdSuffix = ".debug" }
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    lint { abortOnError = true }
    testOptions { unitTests.isIncludeAndroidResources = true }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2026.12.00")
    implementation(composeBom)
    androidTestImplementation(composeBom)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.activity:activity-compose:1.13.1")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.11.1")
    implementation("androidx.exifinterface:exifinterface:1.4.2")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.11.0")
    implementation(platform("com.google.firebase:firebase-bom:35.3.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    implementation("com.google.firebase:firebase-messaging")
    implementation("com.google.firebase:firebase-functions")
    implementation("com.google.firebase:firebase-appcheck-playintegrity")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.11.0")
    testImplementation("org.robolectric:robolectric:4.18.1")
    testImplementation(composeBom)
    testImplementation("androidx.compose.ui:ui-test-junit4")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
