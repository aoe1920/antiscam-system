package vn.edu.hcmus.smartguard.alert

import java.io.File
import javax.xml.parsers.DocumentBuilderFactory
import kotlin.math.pow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.w3c.dom.Element

class AlertCardLooksTest {
    private fun res(path: String): List<Element> {
        val nodes = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(File("src/main/res/$path")).getElementsByTagName("*")
        return List(nodes.length) { nodes.item(it) as Element }
    }

    private fun Element.attr(name: String) = getAttribute("android:$name")

    private fun Element.sp() = attr("textSize").removeSuffix("sp").toFloat()

    private fun colour(hex: String): Int = hex.removePrefix("#").toLong(16).toInt()

    private fun luminance(rgb: Int): Double {
        fun part(shift: Int): Double {
            val c = ((rgb shr shift) and 0xFF) / 255.0
            return if (c <= 0.03928) c / 12.92 else ((c + 0.055) / 1.055).pow(2.4)
        }
        return 0.2126 * part(16) + 0.7152 * part(8) + 0.0722 * part(0)
    }

    private fun contrast(a: Int, b: Int): Double {
        val (dark, light) = listOf(luminance(a), luminance(b)).sorted()
        return (light + 0.05) / (dark + 0.05)
    }

    private val card = res("layout/alert_card.xml")
    private val buttons = mapOf("main" to res("layout/alert_button_main.xml"), "side" to res("layout/alert_button_side.xml"))

    private fun fill(name: String) =
        colour(res("drawable/bg_alert_button_$name.xml").first { it.tagName == "solid" }.attr("color"))

    @Test
    fun theCardIsRed() {
        for (colour in listOf(AlertPalette.CARD_TOP, AlertPalette.CARD_BOTTOM)) {
            val red = (colour shr 16) and 0xFF
            val rest = maxOf((colour shr 8) and 0xFF, colour and 0xFF)
            assertTrue("%08X".format(colour), red > 2 * rest)
        }
    }

    @Test
    fun allTextIsLargeEnoughToRead() {
        val texts = (card + buttons.values.flatten()).filter { it.attr("textSize").isNotEmpty() }
        assertEquals(7, texts.size)
        for (text in texts) assertTrue("${text.attr("id")} ${text.attr("textSize")}", text.sp() >= 14)
        for (id in listOf("alert_source", "alert_entity", "alert_advice", "alert_reason")) {
            assertTrue(id, texts.first { it.attr("id") == "@+id/$id" }.sp() >= 18)
        }
        assertTrue(AlertCard.LONG_LABEL_SP >= 18)
        assertTrue(ScoreRing.TOTAL_TEXT >= 14)
    }

    @Test
    fun allTextStandsOutFromItsBackground() {
        val onCard = card.map { it.attr("textColor").ifEmpty { it.attr("tint") } }.filter { it.isNotEmpty() }.map(::colour)
        assertEquals(6, onCard.size)
        val pairs = onCard.flatMap { listOf(it to AlertPalette.CARD_TOP, it to AlertPalette.CARD_BOTTOM) } +
            (AlertPalette.RING_TEXT to AlertPalette.RING_CORE) +
            buttons.map { (name, views) -> colour(views.first { it.attr("textColor").isNotEmpty() }.attr("textColor")) to fill(name) }
        for ((text, ground) in pairs) {
            assertTrue("%08X on %08X = %.2f".format(text, ground, contrast(text, ground)), contrast(text, ground) >= 4.5)
        }
    }

    @Test
    fun everythingToPressIsAtLeast48Dp() {
        for (view in buttons.values.flatten().filter { it.tagName == "Button" }) assertTrue(view.attr("minHeight").removeSuffix("dp").toInt() >= 48)
        val close = card.first { it.tagName == "ImageButton" }
        assertEquals(listOf("48dp", "48dp"), listOf(close.attr("layout_width"), close.attr("layout_height")))
    }

    @Test
    fun theCardIsReadInOrderAndOnlyTheReasonScrolls() {
        val ids = card.map { it.attr("id").removePrefix("@+id/") }
        val order = listOf("alert_source", "alert_entity", "alert_ring", "alert_advice", "alert_reason", "alert_buttons", "alert_close")
        assertEquals(order, ids.filter { it in order })
        val scroll = card.single { it.tagName == "ScrollView" }
        assertEquals(1, scroll.getElementsByTagName("*").length)
        assertEquals("@+id/alert_reason", (scroll.getElementsByTagName("*").item(0) as Element).attr("id"))
    }
}
