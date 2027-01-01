package vn.edu.hcmus.smartguard.domain

data class RedAlert(
    val entity: String?,
    val creditScore: Double,
    val reason: String,
    val entityType: String = entity?.let(EntityTypeGuesser::guess).orEmpty()
) {
    val label: String?
        get() = entity?.let { if (entityType == "phone_number") PhoneFormat.format(it) else AlertText.entity(it) }
}
