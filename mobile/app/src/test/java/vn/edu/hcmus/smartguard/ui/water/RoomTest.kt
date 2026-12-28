package vn.edu.hcmus.smartguard.ui.water

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RoomTest {
    @Test
    fun commonPhonesAtNormalTextSizeAreNotTight() {
        listOf(350, 360, 411, 600).forEach { assertFalse("$it", isTight(it, 1f)) }
    }

    @Test
    fun narrowScreensAndLargeTextAreTight() {
        assertTrue(isTight(320, 1f))
        assertTrue(isTight(349, 1f))
        assertTrue(isTight(411, 1.5f))
        assertFalse(isTight(411, 1.15f))
    }
}
