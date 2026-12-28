package vn.edu.hcmus.smartguard.ui.home

import androidx.compose.ui.text.input.KeyboardType
import org.junit.Assert.assertEquals
import org.junit.Test
import vn.edu.hcmus.smartguard.domain.LookupMode

class LookupKeyboardTest {
    @Test
    fun numbersOpenANumberKeyboardAndTextStaysText() {
        assertEquals(KeyboardType.Phone, keyboardFor(LookupMode.PHONE).keyboardType)
        assertEquals(KeyboardType.Number, keyboardFor(LookupMode.BANK).keyboardType)
        assertEquals(KeyboardType.Text, keyboardFor(LookupMode.TEXT).keyboardType)
        assertEquals(KeyboardType.Text, keyboardFor(LookupMode.QR).keyboardType)
    }
}
