package vn.edu.hcmus.smartguard.ui.water

import androidx.compose.ui.geometry.Size
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LakeFrameTest {
    private val phone = Size(1080f, 2424f)
    private val image = Size(1697f, 927f)
    private val density = 2.625f

    @Test
    fun `day image covers the whole screen`() {
        val rect = LakeFrame.day(Size(1440f, 1080f), phone)
        assertTrue(rect.left <= 0f && rect.top <= 0f)
        assertTrue(rect.right >= phone.width && rect.bottom >= phone.height)
        assertEquals(2424f, rect.height, 0.5f)
        assertEquals((1080f - rect.width) / 2, rect.left, 0.5f)
    }

    @Test
    fun `night image keeps its shape and sits below the status bar`() {
        val rect = LakeFrame.night(image, phone, top = 100f, density = density)
        assertEquals(phone.height, rect.height, 0.5f)
        assertEquals(image.width / image.height, rect.width / rect.height, 0.001f)
        assertEquals(100f + 122f * density - 2424f * 0.3f, rect.top, 0.5f)
        assertEquals((1080f - rect.width) * 0.06f, rect.left, 0.5f)
    }

    @Test
    fun `night image never leaves a gap at the top of a short screen`() {
        val rect = LakeFrame.night(image, Size(900f, 1000f), top = 100f, density = density)
        assertEquals(0f, rect.top, 0.001f)
    }

    @Test
    fun `night image covers a landscape screen`() {
        val rect = LakeFrame.night(image, Size(2424f, 1080f), top = 100f, density = density)
        assertTrue(rect.left <= 0f && rect.top <= 0f)
        assertTrue(rect.right >= 2424f && rect.bottom >= 1080f)
    }

    @Test
    fun `veil is solid before the night image ends`() {
        for (area in listOf(phone, Size(900f, 1000f), Size(720f, 1280f))) {
            val (start, end) = LakeFrame.nightVeil(area, top = 100f, density = density)
            assertTrue(start < end)
            assertTrue(end <= LakeFrame.night(image, area, 100f, density).bottom)
        }
    }
}
