package vn.edu.hcmus.smartguard.domain

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class ProtectionMode(val wire: String, val label: String, val detail: String) {
    STRICT(
        "STRICT",
        "Khắt khe",
        "Nhắc sớm, kể cả khi dấu hiệu còn ít. Nên chọn nếu bạn hay tin lời người lạ hoặc chưa rành các chiêu lừa."
    ),
    RELAXED(
        "RELAXED",
        "Nới lỏng",
        "Chỉ nhắc khi dấu hiệu rõ. Ít nhắc nhầm hơn nhưng dễ bỏ sót tin lừa hơn. Hợp với người đã quen đề phòng."
    );

    companion object {
        fun of(saved: String?): ProtectionMode = entries.firstOrNull { it.wire == saved } ?: STRICT
    }
}

interface ProtectionStorage {
    fun read(): String?
    fun write(value: String)
}

class ProtectionKeeper(private val storage: ProtectionStorage) {
    private val state = MutableStateFlow(ProtectionMode.STRICT)
    val mode: StateFlow<ProtectionMode> = state.asStateFlow()

    fun load() {
        state.value = ProtectionMode.of(storage.read())
    }

    fun choose(next: ProtectionMode) {
        if (state.value == next) return
        state.value = next
        storage.write(next.wire)
    }
}
