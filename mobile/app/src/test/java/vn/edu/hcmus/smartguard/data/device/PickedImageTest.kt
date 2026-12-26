package vn.edu.hcmus.smartguard.data.device

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PickedImageTest {
    @Test
    fun onlySmallPngAndJpegGoOutUntouched() {
        assertTrue(PickedImage.canSendAsIs("image/png", 1_000))
        assertTrue(PickedImage.canSendAsIs("image/jpeg", PickedImage.MAX_BYTES))
        assertFalse(PickedImage.canSendAsIs("image/jpeg", PickedImage.MAX_BYTES + 1))
        assertFalse(PickedImage.canSendAsIs("image/heic", 1_000))
    }

    @Test
    fun largePhotosAreShrunkByPowersOfTwo() {
        assertEquals(1, PickedImage.sampleSize(1080, 2400))
        assertEquals(2, PickedImage.sampleSize(3000, 4000))
        assertEquals(8, PickedImage.sampleSize(12_000, 16_000))
    }

    @Test
    fun uploadNameNeverCarriesTheOriginalFileName() {
        assertEquals("anh.png", PickedImage("image/png", byteArrayOf(1)).name)
        assertEquals("anh.jpg", PickedImage("image/jpeg", byteArrayOf(1)).name)
    }
}
