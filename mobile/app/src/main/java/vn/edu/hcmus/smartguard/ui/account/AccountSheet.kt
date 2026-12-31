package vn.edu.hcmus.smartguard.ui.account

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import vn.edu.hcmus.smartguard.data.device.DeviceRegistrar
import vn.edu.hcmus.smartguard.data.local.TextScaleStore
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.domain.AccountField
import vn.edu.hcmus.smartguard.domain.AccountForm
import vn.edu.hcmus.smartguard.domain.AccountMode
import vn.edu.hcmus.smartguard.ui.home.DangerNote
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.home.PermissionActions
import vn.edu.hcmus.smartguard.ui.home.PermissionState
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.CardHeading
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterFormField
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterPanel
import vn.edu.hcmus.smartguard.ui.water.WaterSegmented

private val ActionShape = RoundedCornerShape(14.dp)
private const val NO_LOGIN_NEEDED_NOTE = "Không cần đăng nhập vẫn tra cứu và gửi SOS được."
private const val ADMIN_WEB_ONLY_NOTE = "Trang quản trị chỉ có trên bản web."

@Composable
fun SignInCard(controller: AccountController, onDone: () -> Unit) {
    val session by SessionStore.session.collectAsState()
    val expiredNotice by SessionStore.expiredNotice.collectAsState()
    val signedIn = session?.isExpired() == false
    val focusManager = LocalFocusManager.current

    LaunchedEffect(Unit) { SessionStore.pruneExpired() }
    LaunchedEffect(signedIn) {
        if (signedIn) {
            focusManager.clearFocus()
            onDone()
        }
    }
    DisposableEffect(controller) { onDispose { controller.clearSensitive() } }

    FrostCard(title = null, gap = 16.dp) {
        CardHeading(if (controller.mode == AccountMode.REGISTER) "Tạo tài khoản SmartGuard" else "Đăng nhập SmartGuard")
        expiredNotice?.let { notice ->
            Box(modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
                DangerNote(notice)
            }
        }
        AuthFormContent(controller)
    }
}

@Composable
fun AccountPanel(permissions: PermissionState, permissionActions: PermissionActions, onClose: () -> Unit) {
    val session = SessionStore.session.collectAsState().value ?: return
    val user = session.user
    val context = LocalContext.current
    val largeText by TextScaleStore.largeText.collectAsState()
    var confirmLogout by remember { mutableStateOf(false) }

    WaterPanel(label = "Tài khoản", onClose = onClose, edge = 16.dp, gap = 8.dp) {
        Text(user.displayName, style = MaterialTheme.typography.titleSmall, color = Water.Ink, modifier = Modifier.semantics { heading() })
        Note("${user.identifier} · ${user.role.label}")
        if (session.isAdmin) Note(ADMIN_WEB_ONLY_NOTE)
        HorizontalDivider(color = Water.Hairline, modifier = Modifier.padding(vertical = 6.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("Cỡ chữ lớn (≥ 18sp)", style = MaterialTheme.typography.titleSmall, color = Water.Ink)
                Note("Tăng kích thước chữ nội dung cho dễ đọc.")
            }
            Switch(checked = largeText, onCheckedChange = TextScaleStore::choose)
        }
        HorizontalDivider(color = Water.Hairline, modifier = Modifier.padding(vertical = 6.dp))
        ProtectionLayers(permissions, permissionActions)
        if (confirmLogout) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(ActionShape)
                    .background(Water.Now.row)
                    .border(1.dp, Water.Danger, ActionShape)
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                DangerNote("Sau khi đăng xuất, máy này sẽ không nhận cảnh báo SOS của người thân nữa.")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    WaterButton(
                        text = "Xác nhận đăng xuất",
                        onClick = {
                            confirmLogout = false
                            onClose()
                            DeviceRegistrar.unregisterOnLogout(context)
                        },
                        kind = WaterButtonKind.Soft,
                        compact = true
                    )
                    WaterButton(
                        text = "Huỷ",
                        onClick = { confirmLogout = false },
                        compact = true
                    )
                }
            }
        } else {
            Text(
                "Đăng xuất",
                style = MaterialTheme.typography.titleSmall,
                color = Water.Ink,
                modifier = Modifier
                    .padding(top = 6.dp)
                    .fillMaxWidth()
                    .clip(ActionShape)
                    .background(Water.Now.row)
                    .border(1.dp, Water.Now.rowEdge, ActionShape)
                    .clickable(role = Role.Button) { confirmLogout = true }
                    .heightIn(min = 44.dp)
                    .wrapContentHeight(Alignment.CenterVertically)
                    .padding(horizontal = 14.dp)
            )
        }
    }
}

@Composable
private fun AuthFormContent(controller: AccountController) {
    val focusManager = LocalFocusManager.current
    val isRegister = controller.mode == AccountMode.REGISTER
    val passwordTransform = if (controller.revealPassword) {
        VisualTransformation.None
    } else {
        PasswordVisualTransformation()
    }

    WaterSegmented(
        options = AccountMode.entries.map { it.label },
        selected = controller.mode.ordinal,
        onSelect = { controller.selectMode(AccountMode.entries[it]) }
    )

    controller.notice?.let { message ->
        Text(
            message,
            style = MaterialTheme.typography.bodyMedium,
            color = Water.Ink,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
        )
    }

    if (isRegister) {
        WaterFormField(
            label = "Họ và tên",
            value = controller.fullName,
            onValueChange = controller::editFullName,
            error = controller.errors[AccountField.FULL_NAME],
            enabled = !controller.busy,
            keyboardOptions = KeyboardOptions(
                capitalization = KeyboardCapitalization.Words,
                keyboardType = KeyboardType.Text,
                imeAction = ImeAction.Next
            )
        )
    }

    WaterFormField(
        label = "Số điện thoại",
        value = controller.phone,
        onValueChange = controller::editPhone,
        error = controller.errors[AccountField.PHONE],
        enabled = !controller.busy,
        keyboardOptions = KeyboardOptions(
            keyboardType = KeyboardType.Phone,
            imeAction = ImeAction.Next
        )
    )

    if (isRegister) {
        WaterFormField(
            label = "Email (không bắt buộc)",
            value = controller.email,
            onValueChange = controller::editEmail,
            error = controller.errors[AccountField.EMAIL],
            enabled = !controller.busy,
            keyboardOptions = KeyboardOptions(
                keyboardType = KeyboardType.Email,
                imeAction = ImeAction.Next
            )
        )
    }

    WaterFormField(
        label = "Mật khẩu",
        value = controller.password,
        onValueChange = controller::editPassword,
        hint = if (isRegister) "Ít nhất ${AccountForm.PASSWORD_MIN} ký tự." else null,
        error = controller.errors[AccountField.PASSWORD],
        enabled = !controller.busy,
        keyboardOptions = KeyboardOptions(
            keyboardType = KeyboardType.Password,
            autoCorrect = false,
            imeAction = if (isRegister) ImeAction.Next else ImeAction.Done
        ),
        visualTransformation = passwordTransform,
        trailing = {
            PasswordVisibilityButton(
                revealed = controller.revealPassword,
                enabled = !controller.busy,
                revealLabel = "Hiện mật khẩu",
                hideLabel = "Ẩn mật khẩu",
                onToggle = controller::toggleRevealPassword
            )
        }
    )

    if (isRegister) {
        WaterFormField(
            label = "Nhập lại mật khẩu",
            value = controller.confirm,
            onValueChange = controller::editConfirm,
            error = controller.errors[AccountField.CONFIRM],
            enabled = !controller.busy,
            keyboardOptions = KeyboardOptions(
                keyboardType = KeyboardType.Password,
                autoCorrect = false,
                imeAction = ImeAction.Done
            ),
            visualTransformation = passwordTransform,
            trailing = {
                PasswordVisibilityButton(
                    revealed = controller.revealPassword,
                    enabled = !controller.busy,
                    revealLabel = "Hiện mật khẩu nhập lại",
                    hideLabel = "Ẩn mật khẩu nhập lại",
                    onToggle = controller::toggleRevealPassword
                )
            }
        )
    }

    controller.failure?.let { message ->
        Box(modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
            DangerNote(message)
        }
    }

    WaterButton(
        text = when {
            controller.busy -> "Đang xử lý…"
            isRegister -> "Đăng ký"
            else -> "Đăng nhập"
        },
        onClick = {
            focusManager.clearFocus()
            controller.submit()
        },
        enabled = !controller.busy,
        modifier = Modifier.fillMaxWidth()
    )

    Note(NO_LOGIN_NEEDED_NOTE)
}

@Composable
private fun PasswordVisibilityButton(
    revealed: Boolean,
    enabled: Boolean,
    revealLabel: String,
    hideLabel: String,
    onToggle: () -> Unit
) {
    IconButton(
        onClick = onToggle,
        enabled = enabled,
        modifier = Modifier.size(44.dp)
    ) {
        Icon(
            imageVector = if (revealed) WaterIcons.EyeOff else WaterIcons.Eye,
            contentDescription = if (revealed) hideLabel else revealLabel,
            tint = Water.Ink2,
            modifier = Modifier.size(20.dp)
        )
    }
}
