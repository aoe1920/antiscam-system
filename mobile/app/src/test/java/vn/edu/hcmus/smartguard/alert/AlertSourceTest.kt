package vn.edu.hcmus.smartguard.alert

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AlertSourceTest {
    @After
    fun clear() {
        AlertOverlayState.latestBanner = null
    }

    @Test
    fun everySourceHasItsOwnTitleAndIcon() {
        val all = AlertSource.values().toList()
        assertEquals(all.size, all.map { it.title }.toSet().size)
        assertEquals(all.size, all.map { it.icon }.toSet().size)
    }

    @Test
    fun theTitleStartsWithWhereTheAlertCameFrom() {
        assertTrue(AlertSource.CALL.title.startsWith("Cuộc gọi"))
        assertTrue(AlertSource.MESSAGE.title.startsWith("Tin nhắn"))
        assertTrue(AlertSource.EMAIL.title.startsWith("Email"))
        assertTrue(AlertSource.FAMILY.title.endsWith("người thân"))
        assertTrue(AlertSource.CHECK.title.startsWith("Kết quả"))
    }

    @Test
    fun theHomeBannerKeepsTheSourceOfTheLatestAlert() {
        AlertOverlayState.emitRedAlert(AlertSource.CALL, "0900000001", 15.0, "Đã bị tố cáo.")
        assertEquals(AlertBanner(AlertSource.CALL, "0900000001, 15 trên 100 điểm. Đã bị tố cáo."), AlertOverlayState.latestBanner)
        AlertOverlayState.emitRedAlert(AlertSource.MESSAGE, "0900000001", 15.0, "Đã bị tố cáo.")
        assertEquals(AlertSource.MESSAGE, AlertOverlayState.latestBanner?.source)
    }
}
