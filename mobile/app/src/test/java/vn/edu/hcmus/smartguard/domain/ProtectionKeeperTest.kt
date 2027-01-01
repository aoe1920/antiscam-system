package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Test

class ProtectionKeeperTest {
    private class Memory(var saved: String? = null) : ProtectionStorage {
        var writes = 0

        override fun read(): String? = saved

        override fun write(value: String) {
            saved = value
            writes += 1
        }
    }

    @Test
    fun `is strict until the user chooses, also before loading`() {
        assertEquals(ProtectionMode.STRICT, ProtectionKeeper(Memory("RELAXED")).mode.value)
        assertEquals(ProtectionMode.STRICT, ProtectionKeeper(Memory()).apply { load() }.mode.value)
    }

    @Test
    fun `restores the relaxed choice`() {
        assertEquals(ProtectionMode.RELAXED, ProtectionKeeper(Memory("RELAXED")).apply { load() }.mode.value)
    }

    @Test
    fun `an unknown saved value falls back to strict`() {
        for (saved in listOf("", "relaxed", "RELAXED ", "OFF")) {
            assertEquals(saved, ProtectionMode.STRICT, ProtectionKeeper(Memory(saved)).apply { load() }.mode.value)
        }
    }

    @Test
    fun `saves each change once`() {
        val memory = Memory()
        val keeper = ProtectionKeeper(memory).apply { load() }
        keeper.choose(ProtectionMode.RELAXED)
        keeper.choose(ProtectionMode.RELAXED)
        assertEquals("RELAXED" to 1, memory.saved to memory.writes)
        keeper.choose(ProtectionMode.STRICT)
        assertEquals("STRICT" to 2, memory.saved to memory.writes)
    }
}
