package vn.edu.hcmus.smartguard.ui.home

import android.Manifest
import android.app.role.RoleManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import vn.edu.hcmus.smartguard.service.call.HangUp

data class PermissionState(

    val callScreeningSupported: Boolean,
    val callScreening: Boolean,
    val notificationListener: Boolean,
    val overlay: Boolean,
    val notifications: Boolean,
    val location: Boolean,
    val contacts: Boolean,
    val hangUp: Boolean = false
) {
    val locationAndContacts: Boolean
        get() = location && contacts

    val layers: List<Boolean>
        get() = listOfNotNull(
            callScreening.takeIf { callScreeningSupported },
            hangUp.takeIf { callScreeningSupported },
            notificationListener,
            overlay,
            notifications,
            locationAndContacts
        )
}

object PermissionChecker {
    const val FASTEST_HUMAN_ANSWER_MS = 1_000L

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
            notifications = NotificationManagerCompat.from(context).areNotificationsEnabled(),
            location = hasAnyLocation(context),
            contacts = granted(context, Manifest.permission.READ_CONTACTS),
            hangUp = canHangUp(context)
        )
    }

    fun canHangUp(context: Context): Boolean = missingHangUp(context).isEmpty()

    fun missingHangUp(context: Context): List<String> = HangUp.PERMISSIONS.filterNot { granted(context, it) }

    fun missingNotifications(context: Context): List<String> =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            !granted(context, Manifest.permission.POST_NOTIFICATIONS)
        ) listOf(Manifest.permission.POST_NOTIFICATIONS) else emptyList()

    fun missingLocationAndContacts(context: Context): List<String> = buildList {
        if (!hasAnyLocation(context)) {
            add(Manifest.permission.ACCESS_FINE_LOCATION)
            add(Manifest.permission.ACCESS_COARSE_LOCATION)
        }
        if (!granted(context, Manifest.permission.READ_CONTACTS)) add(Manifest.permission.READ_CONTACTS)
    }

    fun androidRefusedToAsk(stillMissing: Boolean, couldExplainBefore: Boolean, canExplainNow: Boolean, answeredInMs: Long): Boolean =
        stillMissing && !couldExplainBefore && !canExplainNow && answeredInMs < FASTEST_HUMAN_ANSWER_MS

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
