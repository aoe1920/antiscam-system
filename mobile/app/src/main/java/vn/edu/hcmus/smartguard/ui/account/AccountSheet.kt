package vn.edu.hcmus.smartguard.ui.account

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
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
import vn.edu.hcmus.smartguard.domain.Session
import vn.edu.hcmus.smartguard.ui.home.DangerNote
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.SheetTone
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterFormField
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterPanel
import vn.edu.hcmus.smartguard.ui.water.WaterSegmented
import vn.edu.hcmus.smartguard.ui.water.WaterSheet

private val ActionShape = RoundedCornerShape(14.dp)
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
        controller.mode == AccountMode.REGISTER -> "Tạo tài khoản SmartGuard"
        else -> "Đăng nhập SmartGuard"
    }

    val cameToSignIn = remember { signedIn == null }
    LaunchedEffect(signedIn != null) { if (cameToSignIn && signedIn != null) handleClose() }

    if (signedIn != null) {
        if (!cameToSignIn) AccountPanel(signedIn, onClose = handleClose) {
            SessionStore.clear()
            handleClose()
        }
    } else {
        WaterSheet(title = title, onClose = handleClose, tone = SheetTone.Frost) { AuthFormContent(controller = controller) }
    }
}

@Composable
private fun AccountPanel(session: Session, onClose: () -> Unit, onSignOut: () -> Unit) {
    val user = session.user
    WaterPanel(label = "Tài khoản", onClose = onClose, edge = 16.dp, width = 280.dp, gap = 8.dp) {
        Text(user.displayName, style = MaterialTheme.typography.titleSmall, color = Water.Ink, modifier = Modifier.semantics { heading() })
        Note("${user.identifier} · ${user.role.label}")
        if (session.isAdmin) Note(ADMIN_WEB_ONLY_NOTE)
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
                .clickable(role = Role.Button, onClick = onSignOut)
                .heightIn(min = 44.dp)
                .wrapContentHeight(Alignment.CenterVertically)
                .padding(horizontal = 14.dp)
        )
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
