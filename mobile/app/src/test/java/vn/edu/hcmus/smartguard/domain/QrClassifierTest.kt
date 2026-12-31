package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class QrClassifierTest {
    @Test
    fun classifiesVietQrGroupInvitesLinksUnsupportedAndPlainText() {
        assertEquals(QrKind.VIETQR, QrClassifier.classify("https://img.vietqr.io/image/970436-190000000123-compact.png").kind)

        val zalo = QrClassifier.classify("https://zalo.me/g/abc123")
        assertEquals(QrKind.GROUP_INVITE, zalo.kind)
        assertEquals("zalo", zalo.groupPlatform)
        assertNotNull(zalo.groupWarning)

        val tg = QrClassifier.classify("t.me/+secretGroupCode")
        assertEquals(QrKind.GROUP_INVITE, tg.kind)
        assertEquals("telegram", tg.groupPlatform)
        assertTrue(tg.normalizedUrl!!.startsWith("https://"))

        val ms = QrClassifier.classify("https://m.me/j/AbCd123")
        assertEquals(QrKind.GROUP_INVITE, ms.kind)
        assertEquals("messenger", ms.groupPlatform)

        val link = QrClassifier.classify("vietcombank-xacminh.top/login")
        assertEquals(QrKind.LINK, link.kind)
        assertEquals("https://vietcombank-xacminh.top/login", link.normalizedUrl)

        assertEquals(QrKind.UNSUPPORTED, QrClassifier.classify("WIFI:T:WPA;S:Home;P:12345678;;").kind)
        assertEquals(QrKind.UNSUPPORTED, QrClassifier.classify("BEGIN:VCARD\nVERSION:3.0\nFN:Test\nEND:VCARD").kind)
        assertEquals(QrKind.UNSUPPORTED, QrClassifier.classify("a".repeat(2_001)).kind)
        assertEquals(QrKind.TEXT, QrClassifier.classify("Chuyen coc 500k de giu phong ngay").kind)
    }
}
