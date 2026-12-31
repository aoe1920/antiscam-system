package vn.edu.hcmus.smartguard.data.remote

import retrofit2.http.GET
import vn.edu.hcmus.smartguard.util.runSuspendCatching

data class ScoringWeightsDto(
    val graph: Double? = null,
    val psychology: Double? = null,
    val community: Double? = null,
    val image: Double? = null
)

data class ScoringThresholdsDto(
    val safe: Double? = null,
    val caution: Double? = null,
    val high_risk: Double? = null
)

data class ScoringConfigDto(
    val weights: ScoringWeightsDto? = null,
    val thresholds: ScoringThresholdsDto? = null
)

data class ScoringConfig(
    val graphWeight: Double = 0.4,
    val psychologyWeight: Double = 0.25,
    val communityWeight: Double = 0.2,
    val imageWeight: Double = 0.15,
    val safeThreshold: Double = 80.0,
    val cautionThreshold: Double = 50.0,
    val highRiskThreshold: Double = 25.0
) {
    companion object {
        val DEFAULT = ScoringConfig()

        fun fromDto(dto: ScoringConfigDto?): ScoringConfig {
            if (dto == null) return DEFAULT
            val w = dto.weights
            val t = dto.thresholds
            val graph = w?.graph?.takeIf { it.isFinite() && it >= 0.0 } ?: DEFAULT.graphWeight
            val psy = w?.psychology?.takeIf { it.isFinite() && it >= 0.0 } ?: DEFAULT.psychologyWeight
            val com = w?.community?.takeIf { it.isFinite() && it >= 0.0 } ?: DEFAULT.communityWeight
            val img = w?.image?.takeIf { it.isFinite() && it >= 0.0 } ?: DEFAULT.imageWeight
            val safe = t?.safe?.takeIf { it.isFinite() && it in 0.0..100.0 } ?: DEFAULT.safeThreshold
            val caution = t?.caution?.takeIf { it.isFinite() && it in 0.0..safe } ?: DEFAULT.cautionThreshold
            val highRisk = t?.high_risk?.takeIf { it.isFinite() && it in 0.0..caution } ?: DEFAULT.highRiskThreshold
            return ScoringConfig(
                graphWeight = graph,
                psychologyWeight = psy,
                communityWeight = com,
                imageWeight = img,
                safeThreshold = safe,
                cautionThreshold = caution,
                highRiskThreshold = highRisk
            )
        }
    }
}

interface ScoringApi {
    @GET("scoring/config")
    suspend fun getConfig(): ApiEnvelope<ScoringConfigDto>
}

object ScoringConfigStore {
    @Volatile
    var current: ScoringConfig = ScoringConfig.DEFAULT
        private set

    suspend fun refresh(api: ScoringApi = SmartGuardNetwork.openService(ScoringApi::class.java)): ScoringConfig {
        val fetched = runSuspendCatching { api.getConfig().data }.getOrNull()
        if (fetched != null) current = ScoringConfig.fromDto(fetched)
        return current
    }
}
