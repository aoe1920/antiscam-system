package vn.edu.hcmus.smartguard.ui.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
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
import vn.edu.hcmus.smartguard.domain.Session
import vn.edu.hcmus.smartguard.ui.home.DangerNote
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterFormField
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterSegmented
import vn.edu.hcmus.smartguard.ui.water.WaterSheet

private const val NO_LOGIN_NEEDED_NOTE = "Không cần đăng nhập vẫn tra cứu và gửi SOS được."
private const val ADMIN_WEB_ONLY_NOTE = "Trang quản trị chỉ có trên bản web."

@Composable
fun AccountSheet(controller: AccountController, onClose: () -> Unit) {
    val session by SessionStore.session.collectAsState()
    val signedIn = session?.takeIf { !it.isExpired() }
    val handleClose: () -> Unit = {
        controller.clearSensitive()
        onClose()
    }

    LaunchedEffect(Unit) { SessionStore.pruneExpired() }
    DisposableEffect(controller) {
        onDispose { controller.clearSensitive() }
    }

    val title = when {
        signedIn != null -> "Tài khoản"
        controller.mode == AccountMode.REGISTER -> "Tạo tài khoản SmartGuard"
        else -> "Đăng nhập SmartGuard"
    }

    WaterSheet(title = title, onClose = handleClose) {
        if (signedIn != null) {
            SignedInContent(
                session = signedIn,
                onSignOut = {
                    SessionStore.clear()
                    handleClose()
                }
            )
        } else {
            AuthFormContent(controller = controller)
        }
    }
}

@Composable
private fun SignedInContent(session: Session, onSignOut: () -> Unit) {
    val user = session.user
    val idLabel = when {
        user.isGoogleAccount && user.email != null -> "Email"
        user.isGoogleAccount -> "Tài khoản"
        else -> "Số điện thoại"
    }

    Text(user.displayName, style = MaterialTheme.typography.titleMedium, color = Water.Ink)
    HorizontalDivider(color = Water.Hairline)
    InfoLine(label = idLabel, value = user.identifier)
    InfoLine(label = "Vai trò", value = user.role.label)
    if (session.isAdmin) Note(ADMIN_WEB_ONLY_NOTE)
    WaterButton(
        text = "Đăng xuất",
        onClick = onSignOut,
        kind = WaterButtonKind.Soft,
        modifier = Modifier.fillMaxWidth()
    )
    Note(NO_LOGIN_NEEDED_NOTE)
}

@Composable
private fun InfoLine(label: String, value: String) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
        Text(value, style = MaterialTheme.typography.bodyMedium, color = Water.Ink)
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

    Note(NO_LOGIN_NEEDED_NOTE)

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
        modifier = Modifier.size(48.dp)
    ) {
        Icon(
            imageVector = if (revealed) WaterIcons.EyeOff else WaterIcons.Eye,
            contentDescription = if (revealed) hideLabel else revealLabel,
            tint = Water.Ink2,
            modifier = Modifier.size(20.dp)
        )
    }
}
