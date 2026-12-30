package vn.edu.hcmus.smartguard.ui

import android.app.role.RoleManager
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.alert.AlertSource
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.alert.SosPush
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar
import vn.edu.hcmus.smartguard.data.local.ThemeStore
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.ui.home.HomeScreen
import vn.edu.hcmus.smartguard.ui.theme.SmartGuardTheme

class MainActivity : ComponentActivity() {
    private val roleLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        dressWindow(ThemeStore.dark.value)
        super.onCreate(savedInstanceState)
        DeviceRegistrar.sync(this)

        if (savedInstanceState == null) handleAlertIntent(intent)
        setContent {
            val dark by ThemeStore.dark.collectAsState()
            LaunchedEffect(dark) { dressWindow(dark) }
            SmartGuardTheme(dark) {
                HomeScreen(activity = this)
            }
        }
    }

    private fun dressWindow(dark: Boolean) {
        val clear = Color.TRANSPARENT
        enableEdgeToEdge(
            statusBarStyle = if (dark) SystemBarStyle.dark(clear) else SystemBarStyle.light(clear, clear),
            navigationBarStyle = SystemBarStyle.dark(clear)
        )
        window.setBackgroundDrawableResource(if (dark) R.color.water_night else R.color.water_sky)
    }

    override fun onResume() {
        super.onResume()

        SmartGuardNetwork.warmUp()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleAlertIntent(intent)
    }

    private fun handleAlertIntent(intent: Intent?) {
        if (intent == null) return
        if (intent.getBooleanExtra(RedAlertOverlayManager.EXTRA_ALARM_OFF, false)) RedAlertOverlayManager.stopAlarm()
        val data = ALERT_KEYS.mapNotNull { key -> intent.getStringExtra(key)?.let { key to it } }.toMap()
        val push = SosPush.parse(data, intent.getLongExtra(EXTRA_SENT_TIME, 0L)) ?: return
        ALERT_KEYS.forEach(intent::removeExtra)
        RedAlertOverlayManager.show(this, AlertSource.FAMILY, push.alert, fromUserTap = true, actions = push.actions)
    }

    fun requestCallScreeningRole() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = getSystemService(RoleManager::class.java)
            if (roleManager != null && !roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)) {
                roleLauncher.launch(roleManager.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING))
            }
        }
    }

    private companion object {
        const val EXTRA_SENT_TIME = "sent_time"
        val ALERT_KEYS = listOf("type", "suspicious_entity", "credit_score", "user_id", "sender_name", "lat", "lng")
    }
}
