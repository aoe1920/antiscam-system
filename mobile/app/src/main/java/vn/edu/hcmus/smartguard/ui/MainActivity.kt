package vn.edu.hcmus.smartguard.ui

import android.app.role.RoleManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.ui.home.HomeScreen
import vn.edu.hcmus.smartguard.ui.theme.SmartGuardTheme

class MainActivity : ComponentActivity() {
    private val roleLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        DeviceRegistrar.sync(this)
        // Chỉ xử lý intent mở từ thông báo FCM lần đầu, không bật lại cảnh báo khi xoay màn hình.
        if (savedInstanceState == null) handleAlertIntent(intent)
        setContent {
            SmartGuardTheme {
                HomeScreen(activity = this)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        // Đánh thức backend (Render free) mỗi khi người dùng mở app; tự giới hạn 5 phút/lần.
        SmartGuardNetwork.warmUp()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleAlertIntent(intent)
    }

    /**
     * Khi app ở nền, FCM tự hiện thông báo; người dùng chạm vào thì các trường data của tin
     * (suspicious_entity, credit_score, user_id...) được gắn vào intent mở MainActivity.
     */
    private fun handleAlertIntent(intent: Intent?) {
        val entity = intent?.getStringExtra(EXTRA_ENTITY) ?: return
        val score = intent.getStringExtra(EXTRA_SCORE)?.toDoubleOrNull() ?: 0.0
        val who = intent.getStringExtra(EXTRA_USER_ID)
        val reason = if (who.isNullOrBlank()) {
            "Người thân đang tiếp xúc thực thể lừa đảo mức CRITICAL!"
        } else {
            "Người thân ($who) đang tiếp xúc thực thể lừa đảo mức CRITICAL!"
        }
        intent.removeExtra(EXTRA_ENTITY)
        // Người dùng vừa chạm thông báo: chỉ hiện khung đỏ, không kêu lại, không đăng thông báo trùng.
        RedAlertOverlayManager.show(this, entity, score, reason, fromUserTap = true)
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
        const val EXTRA_ENTITY = "suspicious_entity"
        const val EXTRA_SCORE = "credit_score"
        const val EXTRA_USER_ID = "user_id"
    }
}
