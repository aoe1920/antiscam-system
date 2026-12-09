package vn.edu.hcmus.smartguard.ui

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.data.SmartGuardNetwork
import vn.edu.hcmus.smartguard.data.SosTriggerPayload
import vn.edu.hcmus.smartguard.data.VerifyEntityPayload
import vn.edu.hcmus.smartguard.service.AlertOverlayState

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                SmartGuardMobileScreen()
            }
        }
    }
}

@Composable
fun SmartGuardMobileScreen() {
    val scope = rememberCoroutineScope()
    var query by remember { mutableStateOf("0987654321") }
    var statusText by remember { mutableStateOf("Sẵn sàng bảo vệ cuộc gọi & thông báo thanh toán.") }
    var banner by remember { mutableStateOf(AlertOverlayState.latestBannerMessage) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            text = "SmartGuard Android",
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

        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            label = { Text("Số điện thoại hoặc Số tài khoản ngân hàng") },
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
                Text("Tra cứu nhanh")
            }

            Button(
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB91C1C)),
                onClick = {
                    scope.launch {
                        runCatching {
                            SmartGuardNetwork.api.triggerSos(
                                SosTriggerPayload(
                                    user_id = "0912345678",
                                    suspicious_entity = query,
                                    credit_score = 10.0,
                                    incident_type = "MANUAL_BUTTON"
                                )
                            )
                        }
                        statusText = "Đã phát tín hiệu khẩn cấp SOS tới người bảo hộ gia đình!"
                    }
                }
            ) {
                Text("PHÁT SOS KHẨN CẤP")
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
