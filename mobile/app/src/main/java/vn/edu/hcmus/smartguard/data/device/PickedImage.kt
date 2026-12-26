package vn.edu.hcmus.smartguard.data.device

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import java.io.ByteArrayOutputStream
import java.io.InputStream
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody

class PickedImage(val mime: String, val bytes: ByteArray) {
    val name: String get() = if (mime == PNG) "anh.png" else "anh.jpg"

    fun part(field: String): MultipartBody.Part =
        MultipartBody.Part.createFormData(field, name, bytes.toRequestBody(mime.toMediaType()))

    companion object {
        const val MAX_BYTES = 5 * 1024 * 1024
        const val UNREADABLE = "Không đọc được ảnh này. Chọn ảnh khác."
        private const val PNG = "image/png"
        private const val JPEG = "image/jpeg"
        private const val MAX_SIDE = 2_560
        private const val JPEG_QUALITY = 90
        private const val READ_LIMIT = 40 * 1024 * 1024

        fun read(resolver: ContentResolver, uri: Uri): PickedImage? {
            val raw = resolver.openInputStream(uri)?.use { it.readAtMost(READ_LIMIT) }?.takeIf { it.isNotEmpty() } ?: return null
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(raw, 0, raw.size, bounds)
            val mime = bounds.outMimeType ?: return null
            if (canSendAsIs(mime, raw.size)) return PickedImage(mime, raw)
            val options = BitmapFactory.Options().apply { inSampleSize = sampleSize(bounds.outWidth, bounds.outHeight) }
            val bitmap = BitmapFactory.decodeByteArray(raw, 0, raw.size, options) ?: return null
            val packed = ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, it) }.toByteArray()
            bitmap.recycle()
            return PickedImage(JPEG, packed).takeIf { packed.size <= MAX_BYTES }
        }

        fun canSendAsIs(mime: String, size: Int): Boolean = (mime == PNG || mime == JPEG) && size <= MAX_BYTES

        fun sampleSize(width: Int, height: Int): Int {
            var sample = 1
            while (maxOf(width, height) / sample > MAX_SIDE) sample *= 2
            return sample
        }

        private fun InputStream.readAtMost(limit: Int): ByteArray? {
            val out = ByteArrayOutputStream()
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val count = read(buffer)
                if (count < 0) return out.toByteArray()
                if (out.size() + count > limit) return null
                out.write(buffer, 0, count)
            }
        }
    }
}
