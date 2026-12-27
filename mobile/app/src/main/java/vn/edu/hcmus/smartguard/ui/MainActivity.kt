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
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.alert.SosPush
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.ui.home.HomeScreen
import vn.edu.hcmus.smartguard.ui.theme.SmartGuardTheme

class MainActivity : ComponentActivity() {
    private val roleLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )
        super.onCreate(savedInstanceState)
        DeviceRegistrar.sync(this)

        if (savedInstanceState == null) handleAlertIntent(intent)
        setContent {
            SmartGuardTheme {
                HomeScreen(activity = this)
            }
        }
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
        val extras = intent?.extras ?: return
        val data = buildMap {
            for (key in ALERT_KEYS) {
                val value = intent.getStringExtra(key)
                if (value != null) put(key, value)
            }
        }
        if (data.isEmpty() || !extras.containsKey(EXTRA_ENTITY) && !extras.containsKey(EXTRA_USER_ID) && !extras.containsKey(EXTRA_TYPE)) {
            return
        }
        val parsed = SosPush.parse(data, intent.getLongExtra(EXTRA_SENT_TIME, 0L)) ?: return
        intent.removeExtra(EXTRA_ENTITY)
        intent.removeExtra(EXTRA_USER_ID)
        intent.removeExtra(EXTRA_TYPE)
        RedAlertOverlayManager.show(
            this,
            parsed.entity,
            parsed.creditScore,
            parsed.reason,
            fromUserTap = true,
            actions = parsed.actions
        )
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
        const val EXTRA_TYPE = "type"
        const val EXTRA_ENTITY = "suspicious_entity"
        const val EXTRA_SCORE = "credit_score"
        const val EXTRA_USER_ID = "user_id"
        const val EXTRA_SENDER_NAME = "sender_name"
        const val EXTRA_LAT = "lat"
        const val EXTRA_LNG = "lng"
        const val EXTRA_MESSAGE = "message"
        const val EXTRA_SENT_TIME = "sent_time"
        val ALERT_KEYS = listOf(
            EXTRA_TYPE,
            EXTRA_ENTITY,
            EXTRA_SCORE,
            EXTRA_USER_ID,
            EXTRA_SENDER_NAME,
            EXTRA_LAT,
            EXTRA_LNG,
            EXTRA_MESSAGE
        )
    }
}
