package vn.edu.hcmus.smartguard.data.device

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings

object BackgroundProtectionIntents {
    private val XIAOMI_BRANDS = setOf("xiaomi", "redmi", "poco")

    fun isXiaomiDevice(
        manufacturer: String = Build.MANUFACTURER.orEmpty(),
        brand: String = Build.BRAND.orEmpty()
    ): Boolean {
        val m = manufacturer.trim().lowercase()
        val b = brand.trim().lowercase()
        return m in XIAOMI_BRANDS || b in XIAOMI_BRANDS
    }

    fun appDetailsIntent(packageName: String): Intent =
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))

    fun autostartCandidates(packageName: String): List<Intent> = listOf(
        Intent().setComponent(
            ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")
        ),
        Intent().setComponent(
            ComponentName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity")
        ).putExtra("extra_pkgname", packageName),
        appDetailsIntent(packageName)
    )

    fun batteryCandidates(packageName: String): List<Intent> = listOf(
        Intent().setComponent(
            ComponentName("com.miui.powerkeeper", "com.miui.powerkeeper.ui.hiddenapps.HiddenAppsConfigActivity")
        )
            .putExtra("package_name", packageName)
            .putExtra("package_label", "SmartGuard"),
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
        appDetailsIntent(packageName)
    )

    fun pickLaunchable(candidates: List<Intent>, canResolve: (Intent) -> Boolean): Intent {
        require(candidates.isNotEmpty()) { "candidates must not be empty" }
        return candidates.firstOrNull { runCatching { canResolve(it) }.getOrDefault(false) } ?: candidates.last()
    }

    fun openAutostart(context: Context): Boolean = openFirst(context, autostartCandidates(context.packageName))

    fun openBattery(context: Context): Boolean = openFirst(context, batteryCandidates(context.packageName))

    private fun openFirst(context: Context, candidates: List<Intent>): Boolean {
        val pm = context.packageManager
        val chosen = pickLaunchable(candidates) { intent ->
            pm.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY) != null
        }.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (runCatching { context.startActivity(chosen) }.isSuccess) return true
        val fallback = appDetailsIntent(context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return runCatching { context.startActivity(fallback) }.isSuccess
    }
}
