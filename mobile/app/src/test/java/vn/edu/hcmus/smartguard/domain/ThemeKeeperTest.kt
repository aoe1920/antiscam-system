package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ThemeKeeperTest {
    private class Memory(var saved: String? = null) : ThemeStorage {
        var writes = 0

        override fun read(): String? = saved

        override fun write(value: String) {
            saved = value
            writes += 1
        }
    }

    @Test
    fun `starts light when nothing was chosen`() {
        val keeper = ThemeKeeper(Memory()).apply { load() }
        assertFalse(keeper.dark.value)
    }

    @Test
    fun `restores the dark choice`() {
        val keeper = ThemeKeeper(Memory("dark")).apply { load() }
        assertTrue(keeper.dark.value)
    }

    @Test
    fun `treats an unknown saved value as light`() {
        val keeper = ThemeKeeper(Memory("DARK ")).apply { load() }
        assertFalse(keeper.dark.value)
    }

    @Test
    fun `saves each change once`() {
        val memory = Memory()
        val keeper = ThemeKeeper(memory).apply { load() }
        keeper.choose(true)
        keeper.choose(true)
        assertTrue(keeper.dark.value)
        assertEquals("dark", memory.saved)
        assertEquals(1, memory.writes)
        keeper.choose(false)
        assertFalse(keeper.dark.value)
        assertEquals("light", memory.saved)
        assertEquals(2, memory.writes)
    }

    @Test
    fun `load follows the storage again`() {
        val memory = Memory("dark")
        val keeper = ThemeKeeper(memory).apply { load() }
        memory.saved = "light"
        keeper.load()
        assertFalse(keeper.dark.value)
    }
}
