package vn.edu.hcmus.smartguard.domain

data class RedAlert(
    val entity: String,
    val creditScore: Double,
    val reason: String,
    val entityType: String = EntityTypeGuesser.guess(entity)
) {
    val label: String
        get() = if (entityType == "phone_number") PhoneFormat.format(entity) else AlertText.entity(entity)
}
