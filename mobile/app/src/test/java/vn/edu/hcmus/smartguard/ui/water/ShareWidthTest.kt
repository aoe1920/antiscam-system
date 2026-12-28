package vn.edu.hcmus.smartguard.ui.water

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Test

class ShareWidthTest {
    private fun widths(vararg natural: Int, room: Int): List<Float> = shareWidth(natural.map { it.dp }, room.dp).map(Dp::value)

    @Test
    fun spareRoomIsSharedEquallySoLongLabelsStayWider() {
        assertEquals(listOf(60f, 80f, 100f), widths(40, 60, 80, room = 240))
        assertEquals(listOf(40f, 60f), widths(40, 60, room = 100))
    }

    @Test
    fun labelsThatDoNotFitShrinkTogether() {
        assertEquals(listOf(50f, 100f), widths(100, 200, room = 150))
    }

    @Test
    fun noRoomOrNothingMeasuredGivesZero() {
        assertEquals(listOf(0f, 0f), widths(0, 0, room = 100))
        assertEquals(listOf(0f, 0f), widths(40, 60, room = 0))
        assertEquals(emptyList<Float>(), widths(room = 100))
    }
}
