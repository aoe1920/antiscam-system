package vn.edu.hcmus.smartguard.domain

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

interface ThemeStorage {
    fun read(): String?
    fun write(value: String)
}

class ThemeKeeper(private val storage: ThemeStorage) {
    private val state = MutableStateFlow(false)
    val dark: StateFlow<Boolean> = state.asStateFlow()

    fun load() {
        state.value = storage.read() == DARK
    }

    fun choose(dark: Boolean) {
        if (state.value == dark) return
        state.value = dark
        storage.write(if (dark) DARK else LIGHT)
    }

    companion object {
        const val DARK = "dark"
        const val LIGHT = "light"
    }
}
