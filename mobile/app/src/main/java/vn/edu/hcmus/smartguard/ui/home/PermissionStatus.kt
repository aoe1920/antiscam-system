package vn.edu.hcmus.smartguard.ui.home

import android.Manifest
import android.app.role.RoleManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

data class PermissionState(

    val callScreeningSupported: Boolean,
    val callScreening: Boolean,
    val notificationListener: Boolean,
    val overlay: Boolean,
    val notifications: Boolean,
    val location: Boolean,
    val contacts: Boolean
)

object PermissionChecker {
    fun read(context: Context): PermissionState {
        val roleHeld = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            context.getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_CALL_SCREENING) == true
        } else {
            false
        }
        return PermissionState(
            callScreeningSupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q,
            callScreening = roleHeld,
            notificationListener = NotificationManagerCompat.getEnabledListenerPackages(context)
                .contains(context.packageName),
            overlay = Settings.canDrawOverlays(context),
            notifications = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                granted(context, Manifest.permission.POST_NOTIFICATIONS),
            location = hasAnyLocation(context),
            contacts = granted(context, Manifest.permission.READ_CONTACTS)
        )
    }

    fun missingRuntimePermissions(context: Context): Array<String> {
        val list = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            !granted(context, Manifest.permission.POST_NOTIFICATIONS)
        ) list.add(Manifest.permission.POST_NOTIFICATIONS)
        if (!hasAnyLocation(context)) {
            list.add(Manifest.permission.ACCESS_FINE_LOCATION)
            list.add(Manifest.permission.ACCESS_COARSE_LOCATION)
        }
        if (!granted(context, Manifest.permission.READ_CONTACTS)) list.add(Manifest.permission.READ_CONTACTS)
        return list.toTypedArray()
    }

    fun coreReady(state: PermissionState): Boolean =
        (!state.callScreeningSupported || state.callScreening) &&
            state.notificationListener &&
            state.overlay

    private fun hasAnyLocation(context: Context): Boolean =
        granted(context, Manifest.permission.ACCESS_FINE_LOCATION) ||
            granted(context, Manifest.permission.ACCESS_COARSE_LOCATION)

    private fun granted(context: Context, permission: String): Boolean =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED
}
