package vn.edu.hcmus.smartguard.ui.lookup

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import vn.edu.hcmus.smartguard.data.device.PickedImage
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.rememberImagePicker

private val ThumbShape = RoundedCornerShape(14.dp)

@Composable
fun PostImageRow(
    image: PickedImage?,
    enabled: Boolean,
    onPicked: (PickedImage) -> Unit,
    onRemove: () -> Unit,
    onError: (String) -> Unit
) {
    val pick = rememberImagePicker(onPicked = onPicked, onError = onError)
    if (image == null) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            WaterButton(
                text = "Thêm ảnh",
                onClick = pick,
                kind = WaterButtonKind.Soft,
                enabled = enabled,
                leading = WaterIcons.Image
            )
            Text(
                "Không bắt buộc",
                style = MaterialTheme.typography.labelSmall,
                color = Water.Ink2,
                modifier = Modifier.weight(1f)
            )
        }
    } else {
        val targetPx = with(LocalDensity.current) { 56.dp.roundToPx() }
        val thumbnail by produceState<ImageBitmap?>(initialValue = null, image, targetPx) {
            value = withContext(Dispatchers.Default) { decodeThumbnail(image.bytes, targetPx) }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val bitmap = thumbnail
            if (bitmap != null) {
                Image(
                    bitmap = bitmap,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(56.dp)
                        .clip(ThumbShape)
                        .border(1.dp, Water.Hairline, ThumbShape)
                )
            } else {
                Box(
                    modifier = Modifier
                        .size(56.dp)
                        .clip(ThumbShape)
                        .background(Water.Hairline),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(WaterIcons.Image, contentDescription = null, tint = Water.Ink2, modifier = Modifier.size(20.dp))
                }
            }
            Text(
                "Đã thêm ảnh",
                style = MaterialTheme.typography.bodyMedium,
                color = Water.Ink,
                modifier = Modifier.weight(1f)
            )
            IconButton(
                onClick = onRemove,
                enabled = enabled,
                modifier = Modifier
                    .size(48.dp)
                    .alpha(if (enabled) 1f else 0.5f)
            ) {
                Icon(WaterIcons.Close, contentDescription = "Bỏ ảnh", tint = Water.Ink, modifier = Modifier.size(20.dp))
            }
        }
    }
}

private fun decodeThumbnail(bytes: ByteArray, targetPx: Int): ImageBitmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    val options = BitmapFactory.Options().apply {
        inSampleSize = thumbnailSampleSize(bounds.outWidth, bounds.outHeight, targetPx)
    }
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)?.asImageBitmap()
}

internal fun thumbnailSampleSize(width: Int, height: Int, targetPx: Int): Int {
    if (width <= 0 || height <= 0 || targetPx <= 0) return 1
    var sample = 1
    val halfWidth = width / 2
    val halfHeight = height / 2
    while (halfWidth / sample >= targetPx && halfHeight / sample >= targetPx) {
        sample *= 2
    }
    return sample
}
