package vn.edu.hcmus.smartguard.data.device

import android.graphics.BitmapFactory
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine

data class OnDeviceImageResult(
    val text: String,
    val qrPayload: String?
)

object OnDeviceImageReader {
    suspend fun read(image: PickedImage): OnDeviceImageResult {
        val bitmap = runCatching {
            BitmapFactory.decodeByteArray(image.bytes, 0, image.bytes.size)
        }.getOrNull() ?: return OnDeviceImageResult("", null)
        val input = InputImage.fromBitmap(bitmap, 0)
        val qr = scanQr(input)
        val ocr = recognizeText(input)
        return OnDeviceImageResult(text = ocr, qrPayload = qr)
    }

    private suspend fun scanQr(input: InputImage): String? = suspendCancellableCoroutine { cont ->
        val scanner = BarcodeScanning.getClient()
        scanner.process(input)
            .addOnSuccessListener { codes ->
                val raw = codes.firstNotNullOfOrNull { it.rawValue?.trim()?.takeIf(String::isNotEmpty) }
                if (cont.isActive) cont.resume(raw)
                scanner.close()
            }
            .addOnFailureListener {
                if (cont.isActive) cont.resume(null)
                scanner.close()
            }
    }

    private suspend fun recognizeText(input: InputImage): String = suspendCancellableCoroutine { cont ->
        val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        recognizer.process(input)
            .addOnSuccessListener { visionText ->
                if (cont.isActive) cont.resume(visionText.text.trim())
                recognizer.close()
            }
            .addOnFailureListener {
                if (cont.isActive) cont.resume("")
                recognizer.close()
            }
    }
}
