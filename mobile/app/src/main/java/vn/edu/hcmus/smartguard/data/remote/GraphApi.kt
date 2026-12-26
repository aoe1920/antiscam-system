package vn.edu.hcmus.smartguard.data.remote

import retrofit2.http.GET
import retrofit2.http.Query

data class GraphNodeDataDto(
    val id: String? = null,
    val label: String? = null,
    val value: String? = null,
    val type: String? = null,
    val is_violation: Boolean? = null
)

data class GraphNodeElementDto(
    val data: GraphNodeDataDto? = null
)

data class GraphEdgeDataDto(
    val id: String? = null,
    val source: String? = null,
    val target: String? = null,
    val label: String? = null,
    val relationship: String? = null
)

data class GraphEdgeElementDto(
    val data: GraphEdgeDataDto? = null
)

data class GraphElementsDto(
    val nodes: List<GraphNodeElementDto?>? = null,
    val edges: List<GraphEdgeElementDto?>? = null
)

data class EntityGraphPayloadDto(
    val elements: GraphElementsDto? = null
)

interface GraphApi {
    @GET("graph/entity-tree")
    suspend fun entityTree(
        @Query("entity_value") entityValue: String,
        @Query("max_depth") maxDepth: Int = 3
    ): ApiEnvelope<EntityGraphPayloadDto>

    companion object {
        val default: GraphApi by lazy { SmartGuardNetwork.openService(GraphApi::class.java) }
    }
}
