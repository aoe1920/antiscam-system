package vn.edu.hcmus.smartguard.ui

import android.app.role.RoleManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.*
import vn.edu.hcmus.smartguard.service.AlertOverlayState
import vn.edu.hcmus.smartguard.service.RedAlertOverlayManager

class MainActivity : ComponentActivity() {
    private val roleLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        DeviceRegistrar.sync(this)
        handleAlertIntent(intent)
        setContent {
            MaterialTheme {
                SmartGuardMobileScreen(activity = this)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleAlertIntent(intent)
    }

    private fun handleAlertIntent(intent: Intent?) {
        val entity = intent?.getStringExtra("suspicious_entity") ?: return
        val score = intent.getStringExtra("credit_score")?.toDoubleOrNull() ?: 0.0
        RedAlertOverlayManager.show(this, entity, score, "Người thân đang tiếp xúc thực thể lừa đảo mức CRITICAL!")
    }

    fun requestCallScreeningRole() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = getSystemService(RoleManager::class.java)
            if (roleManager != null && !roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)) {
                val intent = roleManager.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING)
                roleLauncher.launch(intent)
            }
        }
    }
}

@Composable
fun SmartGuardMobileScreen(activity: MainActivity) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var userPhone by remember { mutableStateOf(UserPrefs.getUserPhone(context).orEmpty()) }
    var guardianPhone by remember { mutableStateOf("") }
    var query by remember { mutableStateOf("") }
    var statusText by remember { mutableStateOf("Sẵn sàng bảo vệ cuộc gọi & thông báo thanh toán độc lập.") }
    var banner by remember { mutableStateOf(AlertOverlayState.latestBannerMessage) }
    var showQrScanner by remember { mutableStateOf(false) }

    if (showQrScanner) {
        VietQrScannerDialog(
            onQrDetected = { rawQr ->
                showQrScanner = false
                query = rawQr
                scope.launch {
                    runCatching {
                        SmartGuardNetwork.api.verifyVietQr(VietQrPayload(qr_payload = rawQr))
                    }.onSuccess { env ->
                        val d = env.data
                        val risk = d?.account_verification
                        if (risk?.trigger_sos == true || risk?.risk_level == "CRITICAL") {
                            RedAlertOverlayManager.show(
                                context,
                                d?.account_number ?: rawQr,
                                risk.credit_score,
                                "Tài khoản nhận tiền có mức rủi ro ${risk.risk_level}"
                            )
                            banner = AlertOverlayState.latestBannerMessage
                        }
                        statusText = if (d != null) {
                            "VietQR: ${d.bank_name ?: d.bank_bin} - STK ${d.account_number ?: "?"}${d.amount?.let { " - ${it.toLong()}đ" } ?: ""} | Điểm: ${risk?.credit_score ?: 100.0}/100 (${risk?.risk_level ?: "SAFE"})"
                        } else {
                            "Không giải mã được dữ liệu VietQR."
                        }
                    }.onFailure {
                        statusText = "Mã QR không phải chuẩn VietQR Napas hoặc mất kết nối."
                    }
                }
            },
            onDismiss = { showQrScanner = false }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = "SmartGuard",
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold
        )

        if (banner != null) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0xFFB91C1C))
                    .padding(12.dp)
            ) {
                Text(text = banner!!, color = Color.White, fontWeight = FontWeight.SemiBold)
            }
        }


        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("1. Thiết lập quyền bảo vệ nền", fontWeight = FontWeight.SemiBold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { activity.requestCallScreeningRole() }) {
                        Text("Lọc cuộc gọi")
                    }
                    OutlinedButton(onClick = {
                        context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                    }) {
                        Text("Đọc thông báo")
                    }
                    OutlinedButton(onClick = {
                        context.startActivity(
                            Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
                        )
                    }) {
                        Text("Đè màn hình")
                    }
                }
            }
        }


        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("2. Kiểm chứng nhanh & Phát SOS", fontWeight = FontWeight.SemiBold)
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    label = { Text("Số điện thoại / Số tài khoản / Chuỗi VietQR") },
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = {
                        scope.launch {
                            val verdict = try {
                                SmartGuardNetwork.api.verifyEntity(
                                    VerifyEntityPayload(entity_type = "phone_number", value = query)
                                ).data ?: LocalOfflineBlacklist.checkOffline(query)
                            } catch (_: Exception) {
                                LocalOfflineBlacklist.checkOffline(query)
                            }
                            statusText = "Điểm tín nhiệm: ${verdict.credit_score}/100 (${verdict.risk_level}) — ${verdict.message}"
                            if (verdict.risk_level == "CRITICAL") {
                                AlertOverlayState.emitRedAlert(query, verdict.credit_score, verdict.message)
                                banner = AlertOverlayState.latestBannerMessage
                            }
                        }
                    }) {
                        Text("Tra cứu ngay")
                    }

                    Button(onClick = { showQrScanner = true }) {
                        Text("Quét QR")
                    }

                    Button(
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB91C1C)),
                        onClick = {
                            val savedPhone = UserPrefs.getUserPhone(context)
                            if (savedPhone == null) {
                                statusText = "Hãy nhập và lưu SĐT của bạn ở mục 3 trước khi phát SOS."
                            } else {
                                val location = LocationHelper.lastKnown(context)
                                scope.launch {
                                    runCatching {
                                        SmartGuardNetwork.api.triggerSos(
                                            SosTriggerPayload(
                                                user_id = savedPhone,
                                                suspicious_entity = query,
                                                credit_score = 10.0,
                                                incident_type = "MANUAL_BUTTON",
                                                lat = location?.first,
                                                lng = location?.second
                                            )
                                        )
                                    }.onSuccess {
                                        statusText = "Đã phát tín hiệu SOS khẩn cấp tới người bảo hộ qua FCM!"
                                    }.onFailure {
                                        statusText = "Phát SOS thất bại. Kiểm tra kết nối mạng và thử lại."
                                    }
                                }
                            }
                        }
                    ) {
                        Text("PHÁT SOS")
                    }
                }
            }
        }


        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("3. Liên kết Người bảo hộ gia đình", fontWeight = FontWeight.SemiBold)
                OutlinedTextField(
                    value = userPhone,
                    onValueChange = { userPhone = it },
                    label = { Text("SĐT của bạn") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = guardianPhone,
                    onValueChange = { guardianPhone = it },
                    label = { Text("SĐT người thân bảo hộ") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedButton(onClick = {
                    if (!PhoneValidator.isValid(userPhone)) {
                        statusText = "SĐT không hợp lệ. Nhập số di động Việt Nam gồm 10 chữ số."
                    } else {
                        UserPrefs.setUserPhone(context, userPhone)
                        DeviceRegistrar.sync(context)
                        statusText = "Đã lưu SĐT của bạn."
                    }
                }) {
                    Text("Lưu SĐT của tôi")
                }
                Button(onClick = {
                    if (!PhoneValidator.isValid(userPhone) || !PhoneValidator.isValid(guardianPhone)) {
                        statusText = "SĐT không hợp lệ. Nhập số di động Việt Nam gồm 10 chữ số."
                    } else {
                        UserPrefs.setUserPhone(context, userPhone)
                        DeviceRegistrar.sync(context)
                        scope.launch {
                            val ok = runCatching {
                                SmartGuardNetwork.api.linkGuardian(
                                    LinkGuardianPayload(
                                        user_phone = PhoneValidator.normalize(userPhone),
                                        guardian_phone = PhoneValidator.normalize(guardianPhone),
                                        relationship = "Người thân gia đình"
                                    )
                                )
                            }.isSuccess
                            statusText = if (ok) "Đã gửi liên kết bảo hộ tới $guardianPhone!" else "Liên kết thất bại hoặc đã tồn tại."
                        }
                    }
                }) {
                    Text("Liên kết bảo hộ")
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Text(
                text = statusText,
                modifier = Modifier.padding(12.dp),
                style = MaterialTheme.typography.bodyMedium
            )
        }
    }
}
