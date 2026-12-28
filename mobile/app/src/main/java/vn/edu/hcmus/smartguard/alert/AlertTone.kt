package vn.edu.hcmus.smartguard.alert

enum class AlertTone(
    val glow: Int,
    val glowReach: Float,
    val top: Int,
    val edge: Int,
    val eyebrow: Int,
    val haloStart: Int,
    val haloEnd: Int,
    val haloStop: Float
) {
    RED(
        glow = 0xFF652438.toInt(),
        glowReach = 0.82f,
        top = 0xFF222E43.toInt(),
        edge = 0x86FF6575.toInt(),
        eyebrow = 0xFFFFA2A9.toInt(),
        haloStart = 0xFFFF6671.toInt(),
        haloEnd = 0xFFD01938.toInt(),
        haloStop = 0.78f
    ),
    ORANGE(
        glow = 0xFF633427.toInt(),
        glowReach = 0.85f,
        top = 0xFF212E42.toInt(),
        edge = 0x78FF9363,
        eyebrow = 0xFFFFB88B.toInt(),
        haloStart = 0xFFFF9258.toInt(),
        haloEnd = 0xFFDA4123.toInt(),
        haloStop = 1f
    )
}
