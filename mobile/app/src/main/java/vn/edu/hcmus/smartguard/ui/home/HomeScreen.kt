package vn.edu.hcmus.smartguard.ui.home

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.app.ActivityCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.alert.AlertOverlayState
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar
import vn.edu.hcmus.smartguard.data.device.LocationHelper
import vn.edu.hcmus.smartguard.data.local.UserPrefs
import vn.edu.hcmus.smartguard.data.remote.ConfirmGuardianPayload
import vn.edu.hcmus.smartguard.data.remote.EntityVerifier
import vn.edu.hcmus.smartguard.data.remote.LinkGuardianPayload
import vn.edu.hcmus.smartguard.data.remote.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.remote.SosTriggerPayload
import vn.edu.hcmus.smartguard.data.remote.VietQrPayload
import vn.edu.hcmus.smartguard.domain.EntityTypeGuesser
import vn.edu.hcmus.smartguard.domain.PhoneValidator
import vn.edu.hcmus.smartguard.domain.RiskPolicy
import vn.edu.hcmus.smartguard.domain.VietQrDetector
import vn.edu.hcmus.smartguard.ui.MainActivity
import vn.edu.hcmus.smartguard.ui.qr.VietQrScannerDialog
import vn.edu.hcmus.smartguard.ui.theme.AlertRed
import vn.edu.hcmus.smartguard.ui.theme.OkGreen

private const val INVALID_PHONE_MESSAGE = "SĐT không hợp lệ. Nhập số di động Việt Nam gồm 10 chữ số."

@Composable
fun HomeScreen(activity: MainActivity) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val lifecycleOwner = LocalLifecycleOwner.current

    var permState by remember { mutableStateOf(PermissionChecker.read(context)) }
    var userPhone by remember { mutableStateOf(UserPrefs.getUserPhone(context).orEmpty()) }
    var guardianPhone by remember { mutableStateOf("") }
    var protectedPhone by remember { mutableStateOf("") }
    var query by remember { mutableStateOf("") }
    var statusText by remember { mutableStateOf("Sẵn sàng bảo vệ cuộc gọi và thông báo thanh toán.") }
    var banner by remember { mutableStateOf(AlertOverlayState.latestBannerMessage) }
    var loading by remember { mutableStateOf(false) }
    var showQrScanner by remember { mutableStateOf(false) }
    var history by remember { mutableStateOf<List<Map<String, Any>>>(emptyList()) }
    var runtimePermanentlyDenied by remember { mutableStateOf(false) }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                permState = PermissionChecker.read(context)
                banner = AlertOverlayState.latestBannerMessage
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val runtimePermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        permState = PermissionChecker.read(context)
        // Sau khi đã hỏi mà hệ thống không cho hỏi lại nữa ("Không hỏi lại"/từ chối 2 lần) thì chỉ còn mở Cài đặt.
        val stillMissing = PermissionChecker.missingRuntimePermissions(context)
        runtimePermanentlyDenied = stillMissing.isNotEmpty() &&
            stillMissing.none { ActivityCompat.shouldShowRequestPermissionRationale(activity, it) }
    }

    val verifyVietQr: (String) -> Unit = { rawQr ->
        loading = true
        scope.launch {
            runCatching {
                SmartGuardNetwork.api.verifyVietQr(VietQrPayload(qr_payload = rawQr))
            }.onSuccess { env ->
                val d = env.data
                val risk = d?.account_verification
                if (risk != null && RiskPolicy.isDangerous(risk.risk_level, risk.credit_score, risk.trigger_sos)) {
                    RedAlertOverlayManager.show(
                        context,
                        d.account_number ?: rawQr,
                        risk.credit_score,
                        "Tài khoản nhận tiền có mức rủi ro ${risk.risk_level}"
                    )
                    banner = AlertOverlayState.latestBannerMessage
                }
                statusText = if (d != null) {
                    val amount = d.amount?.let { " - ${it.toLong()}đ" } ?: ""
                    "VietQR: ${d.bank_name ?: d.bank_bin} - STK ${d.account_number ?: "?"}$amount | " +
                        "Điểm: ${risk?.credit_score ?: 100.0}/100 (${risk?.risk_level ?: "SAFE"})"
                } else {
                    "Không giải mã được dữ liệu VietQR."
                }
            }.onFailure {
                statusText = "Mã QR không phải chuẩn VietQR Napas hoặc mất kết nối."
            }
            loading = false
        }
    }

    if (showQrScanner) {
        VietQrScannerDialog(
            onQrDetected = { rawQr ->
                showQrScanner = false
                query = rawQr
                verifyVietQr(rawQr)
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
                    .background(AlertRed)
                    .padding(12.dp)
            ) {
                Text(text = banner!!, color = Color.White, fontWeight = FontWeight.SemiBold)
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("1. Quyền bảo vệ nền", fontWeight = FontWeight.SemiBold)
                if (permState.callScreeningSupported) {
                    PermissionRow("Lọc cuộc gọi lạ", permState.callScreening, "Cấp") { activity.requestCallScreeningRole() }
                } else {
                    Text(
                        "– Lọc cuộc gọi lạ: cần Android 10 trở lên",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                PermissionRow("Đọc thông báo tin nhắn", permState.notificationListener, "Mở") {
                    context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                }
                Text(
                    "Đọc thông báo SMS, Zalo, Messenger, Telegram, Viber, WhatsApp, Gmail. SmartGuard chỉ trích " +
                        "SĐT lạ, số tài khoản và đường dẫn để kiểm tra; không gửi nội dung tin nhắn và bỏ qua số có trong danh bạ.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                PermissionRow("Hiện cảnh báo đè màn hình", permState.overlay, "Mở") {
                    context.startActivity(
                        Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
                    )
                }
                val runtimeGranted = permState.notifications && permState.location && permState.contacts
                PermissionRow(
                    "Thông báo, vị trí SOS, danh bạ",
                    runtimeGranted,
                    if (runtimePermanentlyDenied) "Cài đặt" else "Cấp"
                ) {
                    val missing = PermissionChecker.missingRuntimePermissions(context)
                    if (runtimePermanentlyDenied) {
                        context.startActivity(
                            Intent(
                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:${context.packageName}")
                            )
                        )
                    } else if (missing.isNotEmpty()) {
                        runtimePermissionLauncher.launch(missing)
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
                    label = { Text("SĐT / Số tài khoản / Đường dẫn / Chuỗi VietQR") },
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(enabled = !loading && query.isNotBlank(), onClick = {
                        val value = query.trim()
                        if (VietQrDetector.looksLikeVietQr(value)) {
                            verifyVietQr(value)
                        } else {
                            loading = true
                            scope.launch {
                                val verdict = EntityVerifier.verify(
                                    entityType = EntityTypeGuesser.guess(value),
                                    rawValue = value,
                                    userId = UserPrefs.getUserPhone(context)
                                )
                                statusText = if (RiskPolicy.isUnverified(verdict.risk_level)) {
                                    // Không có kết quả thật: không hiện điểm 50 để tránh hiểu nhầm là điểm đánh giá.
                                    "Chưa xác thực được (mất kết nối hoặc máy chủ đang khởi động). Thử lại sau ít phút."
                                } else {
                                    "Điểm tín nhiệm: ${verdict.credit_score}/100 (${verdict.risk_level}) — ${verdict.message}"
                                }
                                if (RiskPolicy.isDangerous(verdict.risk_level, verdict.credit_score, verdict.trigger_sos)) {
                                    RedAlertOverlayManager.show(context, verdict.entity_value, verdict.credit_score, verdict.message)
                                    banner = AlertOverlayState.latestBannerMessage
                                }
                                loading = false
                            }
                        }
                    }) {
                        Text("Tra cứu")
                    }

                    Button(enabled = !loading, onClick = { showQrScanner = true }) {
                        Text("Quét QR")
                    }

                    Button(
                        enabled = !loading,
                        colors = ButtonDefaults.buttonColors(containerColor = AlertRed),
                        onClick = {
                            val savedPhone = UserPrefs.getUserPhone(context)
                            if (savedPhone == null) {
                                statusText = "Hãy nhập và lưu SĐT của bạn ở mục 3 trước khi phát SOS."
                            } else {
                                val location = LocationHelper.lastKnown(context)
                                loading = true
                                scope.launch {
                                    runCatching {
                                        SmartGuardNetwork.api.triggerSos(
                                            SosTriggerPayload(
                                                user_id = savedPhone,
                                                suspicious_entity = query.trim().ifEmpty { "Không rõ" },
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
                                    loading = false
                                }
                            }
                        }
                    ) {
                        Text("SOS")
                    }
                }
                if (loading) {
                    CircularProgressIndicator(modifier = Modifier.size(24.dp))
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("3. Người bảo hộ gia đình", fontWeight = FontWeight.SemiBold)
                OutlinedTextField(
                    value = userPhone,
                    onValueChange = { userPhone = it },
                    label = { Text("SĐT của bạn") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedButton(enabled = !loading, onClick = {
                    if (!PhoneValidator.isValid(userPhone)) {
                        statusText = INVALID_PHONE_MESSAGE
                    } else {
                        UserPrefs.setUserPhone(context, userPhone)
                        DeviceRegistrar.sync(context)
                        statusText = "Đã lưu SĐT của bạn."
                    }
                }) {
                    Text("Lưu SĐT của tôi")
                }

                OutlinedTextField(
                    value = guardianPhone,
                    onValueChange = { guardianPhone = it },
                    label = { Text("SĐT người thân bảo hộ") },
                    modifier = Modifier.fillMaxWidth()
                )
                Button(enabled = !loading, onClick = {
                    if (!PhoneValidator.isValid(userPhone) || !PhoneValidator.isValid(guardianPhone)) {
                        statusText = INVALID_PHONE_MESSAGE
                    } else {
                        UserPrefs.setUserPhone(context, userPhone)
                        DeviceRegistrar.sync(context)
                        loading = true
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
                            loading = false
                        }
                    }
                }) {
                    Text("Gửi lời mời bảo hộ")
                }

                OutlinedTextField(
                    value = protectedPhone,
                    onValueChange = { protectedPhone = it },
                    label = { Text("SĐT người nhờ bạn bảo hộ") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedButton(enabled = !loading, onClick = {
                    val myPhone = UserPrefs.getUserPhone(context)
                    if (myPhone == null || !PhoneValidator.isValid(protectedPhone)) {
                        statusText = "Hãy lưu SĐT của bạn và nhập đúng SĐT người nhờ bảo hộ."
                    } else {
                        loading = true
                        scope.launch {
                            val ok = runCatching {
                                SmartGuardNetwork.api.confirmGuardian(
                                    ConfirmGuardianPayload(
                                        user_phone = PhoneValidator.normalize(protectedPhone),
                                        guardian_phone = myPhone
                                    )
                                )
                            }.isSuccess
                            statusText = if (ok) "Đã xác nhận bảo hộ cho $protectedPhone." else "Không tìm thấy lời mời bảo hộ từ số này."
                            loading = false
                        }
                    }
                }) {
                    Text("Xác nhận lời mời bảo hộ")
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("4. Lịch sử kiểm chứng", fontWeight = FontWeight.SemiBold)
                OutlinedButton(enabled = !loading, onClick = {
                    loading = true
                    scope.launch {
                        runCatching {
                            SmartGuardNetwork.api.getHistory(userId = UserPrefs.getUserPhone(context)).data.orEmpty()
                        }.onSuccess {
                            history = it
                            statusText = "Đã tải ${it.size} bản ghi lịch sử."
                        }.onFailure {
                            statusText = "Không tải được lịch sử. Kiểm tra kết nối mạng."
                        }
                        loading = false
                    }
                }) {
                    Text("Tải lịch sử")
                }
                history.forEach { item ->
                    Text(
                        "${item["entity_value"] ?: "?"} — ${item["risk_level"] ?: "?"}",
                        style = MaterialTheme.typography.bodySmall
                    )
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

@Composable
private fun PermissionRow(label: String, granted: Boolean, actionLabel: String, onAction: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = androidx.compose.ui.Alignment.CenterVertically
    ) {
        Text(
            text = (if (granted) "✔ " else "✖ ") + label,
            color = if (granted) OkGreen else AlertRed,
            modifier = Modifier.weight(1f)
        )
        if (!granted) {
            OutlinedButton(onClick = onAction) { Text(actionLabel) }
        }
    }
}
