package vn.edu.hcmus.smartguard.domain

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import vn.edu.hcmus.smartguard.data.remote.ApiError
import vn.edu.hcmus.smartguard.data.remote.GraphApi
import vn.edu.hcmus.smartguard.data.remote.GraphElementsDto
import vn.edu.hcmus.smartguard.util.runSuspendCatching

data class GraphNode(
    val id: String,
    val type: String,
    val label: String,
    val value: String,
    val isViolation: Boolean,
    val isRoot: Boolean,
    val depth: Int
)

data class GraphEdge(
    val source: String,
    val target: String,
    val relationship: String
)

data class GraphLink(
    val from: String,
    val relationship: String,
    val to: String
) {
    val text: String get() = "$from · $relationship · $to"
}

data class EntityGraph(
    val nodes: List<GraphNode>,
    val edges: List<GraphEdge>,
    val layers: List<List<GraphNode>>,
    val hiddenCount: Int
) {
    val hasOtherEntities: Boolean get() = nodes.size > 1

    fun summary(): String = "Đồ thị liên kết: ${nodes.size} thực thể, ${edges.size} liên kết"

    fun links(): List<GraphLink> {
        val byId = nodes.associateBy { it.id }
        return edges.mapNotNull { edge ->
            val from = byId[edge.source] ?: return@mapNotNull null
            val to = byId[edge.target] ?: return@mapNotNull null
            GraphLink(
                from = from.value.ifBlank { from.label },
                relationship = edge.relationship,
                to = to.value.ifBlank { to.label }
            )
        }
    }

    companion object {
        const val MAX_NODES = 20
        const val UNKNOWN_NODE_LABEL = "Thực thể"
        const val UNKNOWN_EDGE_LABEL = "Liên kết"

        val EMPTY = EntityGraph(emptyList(), emptyList(), emptyList(), 0)

        private val PHONE_PATTERN = Regex("^0\\d{9,10}$")

        private val NODE_LABELS = mapOf(
            "PhoneNumber" to "Số điện thoại",
            "BankAccount" to "Tài khoản ngân hàng",
            "Domain" to "Tên miền",
            "SocialProfile" to "Mạng xã hội",
            "ScamReport" to "Báo cáo vi phạm",
            "ImageHash" to "Ảnh biên lai trùng",
            "Entity" to UNKNOWN_NODE_LABEL
        )

        private val EDGE_LABELS = mapOf(
            "TARGETS_DOMAIN" to "Liên kết tên miền",
            "LINKED_DOMAIN" to "Liên kết tên miền",
            "TARGETS_PHONE" to "Sử dụng SĐT",
            "USES_PHONE" to "Sử dụng SĐT",
            "TARGETS_ACCOUNT" to "Nhận tiền qua STK",
            "USES_ACCOUNT" to "Nhận tiền qua STK",
            "TARGETS_SOCIAL" to "Tài khoản MXH",
            "HAS_EVIDENCE_HASH" to "Trùng ảnh bằng chứng",
            "LINKED" to UNKNOWN_EDGE_LABEL
        )

        fun nodeLabel(rawType: String?): String {
            val key = rawType?.trim().orEmpty()
            return NODE_LABELS[key] ?: UNKNOWN_NODE_LABEL
        }

        fun edgeLabel(rawRelationship: String?): String {
            val key = rawRelationship?.trim().orEmpty()
            return EDGE_LABELS[key] ?: UNKNOWN_EDGE_LABEL
        }

        fun cleanGraphValue(rawType: String?, rawValue: String?): String {
            val type = rawType?.trim().orEmpty()
            var value = stripPrefix(type, rawValue?.trim().orEmpty())
            if (type == "PhoneNumber" || PHONE_PATTERN.matches(value)) {
                value = PhoneFormat.format(value)
            }
            return value
        }

        private fun stripPrefix(rawType: String, rawValue: String): String {
            if (rawValue.isEmpty()) return rawValue
            val prefixes = buildList {
                if (rawType.isNotEmpty()) add(rawType)
                addAll(NODE_LABELS.keys)
            }
            for (prefix in prefixes) {
                if (rawValue.startsWith("$prefix:")) {
                    return rawValue.substring(prefix.length + 1).trim()
                }
            }
            return rawValue
        }

        fun from(queryKey: String, elements: GraphElementsDto?): EntityGraph {
            if (elements == null) return EMPTY
            val rawNodes = LinkedHashMap<String, RawNode>()
            var order = 0
            for (element in elements.nodes.orEmpty()) {
                val data = element?.data ?: continue
                val id = data.id?.trim()?.takeIf { it.isNotEmpty() } ?: continue
                if (id in rawNodes) continue
                val rawType = data.type?.trim().orEmpty()
                val sourceValue = data.value?.trim()?.takeIf { it.isNotEmpty() }
                    ?: data.label?.trim()?.takeIf { it.isNotEmpty() }
                    ?: id
                val stripped = stripPrefix(rawType, sourceValue)
                val cleaned = cleanGraphValue(rawType, sourceValue).ifBlank { id }
                rawNodes[id] = RawNode(
                    id = id,
                    type = rawType.ifEmpty { "Entity" },
                    label = nodeLabel(rawType),
                    value = cleaned,
                    stripped = stripped,
                    isViolation = data.is_violation == true,
                    order = order++
                )
            }
            if (rawNodes.isEmpty()) return EMPTY

            val dedupedEdges = LinkedHashMap<Triple<String, String, String>, GraphEdge>()
            for (element in elements.edges.orEmpty()) {
                val data = element?.data ?: continue
                val source = data.source?.trim()?.takeIf { it.isNotEmpty() } ?: continue
                val target = data.target?.trim()?.takeIf { it.isNotEmpty() } ?: continue
                if (source !in rawNodes || target !in rawNodes) continue
                val rawRel = data.label?.trim()?.takeIf { it.isNotEmpty() }
                    ?: data.relationship?.trim()?.takeIf { it.isNotEmpty() }
                val relationship = edgeLabel(rawRel)
                val triple = Triple(source, target, relationship)
                if (triple !in dedupedEdges) {
                    dedupedEdges[triple] = GraphEdge(source, target, relationship)
                }
            }

            val allNodes = rawNodes.values.toList()
            val allEdges = dedupedEdges.values.toList()
            val rootId = findRootId(queryKey, allNodes)
            val distances = computeDistances(rootId, allEdges)
            val maxConnectedDepth = distances.values.maxOrNull() ?: 0
            val disconnectedLayer = maxConnectedDepth + 1

            val prioritized = allNodes.sortedWith(
                compareBy<RawNode>(
                    { distances[it.id] ?: Int.MAX_VALUE },
                    { !it.isViolation },
                    { it.order }
                )
            )
            val keptRaw = prioritized.take(MAX_NODES)
            val hiddenCount = (allNodes.size - keptRaw.size).coerceAtLeast(0)
            val keptIds = keptRaw.mapTo(HashSet()) { it.id }

            val keptNodes = keptRaw.map { raw ->
                val depth = distances[raw.id] ?: disconnectedLayer
                GraphNode(
                    id = raw.id,
                    type = raw.type,
                    label = raw.label,
                    value = raw.value,
                    isViolation = raw.isViolation,
                    isRoot = raw.id == rootId,
                    depth = depth
                )
            }
            val layers = keptNodes
                .groupBy { it.depth }
                .toSortedMap()
                .values
                .toList()
            val keptEdges = allEdges.filter { it.source in keptIds && it.target in keptIds }

            return EntityGraph(
                nodes = keptNodes,
                edges = keptEdges,
                layers = layers,
                hiddenCount = hiddenCount
            )
        }

        private fun findRootId(queryKey: String, nodes: List<RawNode>): String {
            val trimmed = queryKey.trim()
            if (trimmed.isEmpty()) return nodes.first().id
            val compactQuery = compact(trimmed)
            val normalizedPhone = PhoneValidator.normalize(trimmed)
            val formattedPhone = PhoneFormat.format(trimmed)
            return nodes.firstOrNull { node ->
                node.id.equals(trimmed, ignoreCase = true) ||
                    node.id.equals("node_$trimmed", ignoreCase = true) ||
                    node.value.equals(trimmed, ignoreCase = true) ||
                    node.stripped.equals(trimmed, ignoreCase = true) ||
                    (compactQuery.isNotEmpty() && compact(node.stripped).equals(compactQuery, ignoreCase = true)) ||
                    (normalizedPhone.isNotEmpty() && PhoneValidator.normalize(node.stripped).equals(normalizedPhone, ignoreCase = true)) ||
                    (formattedPhone.isNotEmpty() && node.value.equals(formattedPhone, ignoreCase = true))
            }?.id ?: nodes.first().id
        }

        private fun compact(text: String): String = text.replace(Regex("\\s+"), "")

        private fun computeDistances(rootId: String, edges: List<GraphEdge>): Map<String, Int> {
            val adjacency = HashMap<String, MutableList<String>>()
            for (edge in edges) {
                adjacency.getOrPut(edge.source) { ArrayList() }.add(edge.target)
                adjacency.getOrPut(edge.target) { ArrayList() }.add(edge.source)
            }
            val distances = HashMap<String, Int>()
            val queue = ArrayDeque<String>()
            distances[rootId] = 0
            queue.addLast(rootId)
            while (queue.isNotEmpty()) {
                val current = queue.removeFirst()
                val nextDepth = distances.getValue(current) + 1
                for (neighbor in adjacency[current].orEmpty()) {
                    if (neighbor !in distances) {
                        distances[neighbor] = nextDepth
                        queue.addLast(neighbor)
                    }
                }
            }
            return distances
        }

        private data class RawNode(
            val id: String,
            val type: String,
            val label: String,
            val value: String,
            val stripped: String,
            val isViolation: Boolean,
            val order: Int
        )
    }
}

sealed interface EntityGraphState {
    data object Loading : EntityGraphState
    data class Ready(val graph: EntityGraph) : EntityGraphState
    data class Failed(val message: String) : EntityGraphState
}

class EntityGraphController(
    private val scope: CoroutineScope,
    private val api: GraphApi = GraphApi.default
) {
    private val _state = MutableStateFlow<EntityGraphState>(EntityGraphState.Loading)
    val state: StateFlow<EntityGraphState> = _state

    private var requestId = 0L
    private var currentKey: String? = null
    private var inFlightKey: String? = null
    private var activeJob: Job? = null

    fun load(key: String) {
        val trimmed = key.trim()
        if (trimmed.isEmpty()) {
            requestId++
            activeJob?.cancel()
            activeJob = null
            currentKey = ""
            inFlightKey = null
            _state.value = EntityGraphState.Ready(EntityGraph.EMPTY)
            return
        }
        if (inFlightKey == trimmed) return
        if (currentKey == trimmed && _state.value is EntityGraphState.Ready) return
        currentKey = trimmed
        fetch(trimmed)
    }

    fun retry() {
        val key = currentKey?.takeIf { it.isNotEmpty() } ?: return
        if (inFlightKey != null) return
        fetch(key)
    }

    private fun fetch(key: String) {
        val id = ++requestId
        activeJob?.cancel()
        inFlightKey = key
        _state.value = EntityGraphState.Loading
        activeJob = scope.launch {
            val outcome = runSuspendCatching {
                val envelope = api.entityTree(entityValue = key)
                if (!envelope.success && envelope.data == null) {
                    val serverMessage = envelope.message?.trim()?.takeIf { it.isNotEmpty() }
                    throw ServerMessageException(serverMessage ?: FALLBACK_ERROR)
                }
                EntityGraph.from(key, envelope.data?.elements)
            }
            if (id != requestId) return@launch
            inFlightKey = null
            _state.value = outcome.fold(
                onSuccess = { EntityGraphState.Ready(it) },
                onFailure = { error ->
                    val fallback = (error as? ServerMessageException)?.userMessage ?: FALLBACK_ERROR
                    EntityGraphState.Failed(ApiError.message(error, fallback))
                }
            )
        }
    }

    private class ServerMessageException(val userMessage: String) : Exception(userMessage)

    companion object {
        const val FALLBACK_ERROR = "Chưa tải được đồ thị liên kết."
    }
}
