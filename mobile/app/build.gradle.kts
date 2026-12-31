import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.google.services)
}

val localProps = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

fun signingProp(name: String): String? = System.getenv(name) ?: localProps.getProperty(name)

android {
    namespace = "vn.edu.hcmus.smartguard"
    compileSdk = 34

    defaultConfig {
        applicationId = "vn.edu.hcmus.smartguard"
        minSdk = 26
        targetSdk = 34
        versionCode = 4
        versionName = "1.0.2"
        buildConfigField("String", "API_BASE_URL", "\"https://smartguard-hcmus-api.onrender.com/api/v1/\"")
    }

    signingConfigs {
        create("release") {
            val keystorePath = signingProp("SMARTGUARD_KEYSTORE")
            if (keystorePath != null) {
                storeFile = file(keystorePath)
                storePassword = signingProp("SMARTGUARD_KEYSTORE_PASSWORD")
                keyAlias = signingProp("SMARTGUARD_KEY_ALIAS")
                keyPassword = signingProp("SMARTGUARD_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (signingProp("SMARTGUARD_KEYSTORE") != null) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    composeOptions {
        kotlinCompilerExtensionVersion = libs.versions.composeCompiler.get()
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.material3)
    implementation(libs.activity.compose)
    implementation(libs.fragment.ktx)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.coroutines.android)

    implementation(libs.retrofit)
    implementation(libs.retrofit.gson)
    implementation(libs.okhttp)
    implementation(libs.okhttp.logging)

    implementation(libs.firebase.messaging)

    implementation(libs.mlkit.barcode)
    implementation(libs.mlkit.text)
    implementation(libs.camera.core)
    implementation(libs.camera.camera2)
    implementation(libs.camera.lifecycle)
    implementation(libs.camera.view)

    implementation(libs.osmdroid)

    testImplementation(libs.junit)
}
