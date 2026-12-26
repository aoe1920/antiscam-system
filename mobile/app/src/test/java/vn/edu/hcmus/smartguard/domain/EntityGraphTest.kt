package vn.edu.hcmus.smartguard.domain

import java.io.IOException
import java.util.Collections
import kotlin.coroutines.CoroutineContext
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import vn.edu.hcmus.smartguard.data.remote.ApiEnvelope
import vn.edu.hcmus.smartguard.data.remote.ApiError
import vn.edu.hcmus.smartguard.data.remote.EntityGraphPayloadDto
import vn.edu.hcmus.smartguard.data.remote.GraphApi
import vn.edu.hcmus.smartguard.data.remote.GraphEdgeDataDto
import vn.edu.hcmus.smartguard.data.remote.GraphEdgeElementDto
import vn.edu.hcmus.smartguard.data.remote.GraphElementsDto
import vn.edu.hcmus.smartguard.data.remote.GraphNodeDataDto
import vn.edu.hcmus.smartguard.data.remote.GraphNodeElementDto

class EntityGraphTest {
    private val uncaught: MutableList<Throwable> = Collections.synchronizedList(mutableListOf())
    private val scope = CoroutineScope(
        SupervisorJob() + Dispatchers.Unconfined + CoroutineExceptionHandler { _, error -> uncaught += error }
    )

    @After
    fun tearDown() {
        scope.cancel()
        assertEquals(emptyList<Throwable>(), uncaught.toList())
    }

    private fun node(
        id: String?,
        type: String? = "Entity",
        value: String? = null,
        label: String? = null,
        violation: Boolean? = false
    ) = GraphNodeElementDto(GraphNodeDataDto(id = id, label = label, value = value, type = type, is_violation = violation))

    private fun edge(
        source: String?,
        target: String?,
        label: String? = null,
        relationship: String? = null,
        id: String? = null
    ) = GraphEdgeElementDto(GraphEdgeDataDto(id = id, source = source, target = target, label = label, relationship = relationship))

    private fun elements(
        nodes: List<GraphNodeElementDto?>? = emptyList(),
        edges: List<GraphEdgeElementDto?>? = emptyList()
    ) = GraphElementsDto(nodes = nodes, edges = edges)

    @Test
    fun translatesKnownAndUnknownNodeAndEdgeLabels() {
        val nodeCases = mapOf(
            "PhoneNumber" to "Số điện thoại",
            "BankAccount" to "Tài khoản ngân hàng",
            "Domain" to "Tên miền",
            "SocialProfile" to "Mạng xã hội",
            "ScamReport" to "Báo cáo vi phạm",
            "ImageHash" to "Ảnh biên lai trùng",
            "Entity" to "Thực thể",
            "UnknownKind" to "Thực thể",
            "" to "Thực thể",
            null to "Thực thể"
        )
        for ((raw, expected) in nodeCases) {
            assertEquals("node=$raw", expected, EntityGraph.nodeLabel(raw))
        }

        val edgeCases = mapOf(
            "TARGETS_DOMAIN" to "Liên kết tên miền",
            "LINKED_DOMAIN" to "Liên kết tên miền",
            "TARGETS_PHONE" to "Sử dụng SĐT",
            "USES_PHONE" to "Sử dụng SĐT",
            "TARGETS_ACCOUNT" to "Nhận tiền qua STK",
            "USES_ACCOUNT" to "Nhận tiền qua STK",
            "TARGETS_SOCIAL" to "Tài khoản MXH",
            "HAS_EVIDENCE_HASH" to "Trùng ảnh bằng chứng",
            "LINKED" to "Liên kết",
            "STRANGE_REL" to "Liên kết",
            "" to "Liên kết",
            null to "Liên kết"
        )
        for ((raw, expected) in edgeCases) {
            assertEquals("edge=$raw", expected, EntityGraph.edgeLabel(raw))
        }
    }

    @Test
    fun cleansPrefixesAndFormatsPhoneNumbers() {
        assertEquals("0987 654 321", EntityGraph.cleanGraphValue("PhoneNumber", "PhoneNumber:0987654321"))
        assertEquals("0987 654 321", EntityGraph.cleanGraphValue("PhoneNumber", "+84987654321"))
        assertEquals("0987 654 321", EntityGraph.cleanGraphValue("Entity", "0987654321"))
        assertEquals("1029384756", EntityGraph.cleanGraphValue("BankAccount", "BankAccount: 1029384756"))
        assertEquals("https://scam.vn", EntityGraph.cleanGraphValue("Domain", "Domain:https://scam.vn"))
        assertEquals("abc", EntityGraph.cleanGraphValue("CustomNode", "CustomNode:abc"))
    }

    @Test
    fun dropsNullInvalidDanglingAndDuplicateNodesAndEdges() {
        val raw = elements(
            nodes = listOf(
                null,
                GraphNodeElementDto(null),
                node(null, "PhoneNumber", "0900000001"),
                node("   ", "PhoneNumber", "0900000002"),
                node("n1", "PhoneNumber", "PhoneNumber:0987654321", violation = true),
                node(" n1 ", "PhoneNumber", "PhoneNumber:0999999999", violation = false),
                node("n2", "BankAccount", label = "1029384756", violation = null)
            ),
            edges = listOf(
                null,
                GraphEdgeElementDto(null),
                edge("n1", "missing", "TARGETS_ACCOUNT"),
                edge("missing", "n2", "TARGETS_ACCOUNT"),
                edge(null, "n2", "TARGETS_ACCOUNT"),
                edge("n1", "n2", label = "TARGETS_ACCOUNT"),
                edge(" n1 ", " n2 ", relationship = "USES_ACCOUNT"),
                edge("n1", "n2", label = "TARGETS_PHONE")
            )
        )

        val graph = EntityGraph.from("0987654321", raw)
        assertEquals(2, graph.nodes.size)
        assertEquals("0987 654 321", graph.nodes[0].value)
        assertTrue(graph.nodes[0].isViolation)
        assertEquals("1029384756", graph.nodes[1].value)
        assertFalse(graph.nodes[1].isViolation)
        assertEquals(2, graph.edges.size)
        assertEquals(
            listOf(
                "0987 654 321 · Nhận tiền qua STK · 1029384756",
                "0987 654 321 · Sử dụng SĐT · 1029384756"
            ),
            graph.links().map { it.text }
        )
    }

    @Test
    fun layersByBidirectionalBfsStartingFromMatchedRoot() {
        val raw = elements(
            nodes = listOf(
                node("report", "ScamReport", "Vụ cọc phòng", violation = true),
                node("phone", "PhoneNumber", "0987654321"),
                node("bank", "BankAccount", "1029384756"),
                node("domain", "Domain", "scam.vn")
            ),
            edges = listOf(
                edge("report", "phone", "TARGETS_PHONE"),
                edge("report", "bank", "TARGETS_ACCOUNT"),
                edge("bank", "domain", "TARGETS_DOMAIN")
            )
        )

        val graph = EntityGraph.from("0987 654 321", raw)
        assertEquals(4, graph.layers.size)
        assertEquals(listOf("phone"), graph.layers[0].map { it.id })
        assertTrue(graph.layers[0].single().isRoot)
        assertEquals(listOf("report"), graph.layers[1].map { it.id })
        assertEquals(listOf("bank"), graph.layers[2].map { it.id })
        assertEquals(listOf("domain"), graph.layers[3].map { it.id })
        assertEquals(0, graph.hiddenCount)
    }

    @Test
    fun capsAtTwentyPrioritizingCloserAndViolationNodes() {
        val nodes = mutableListOf(node("root", "PhoneNumber", "0900000001"))
        val edges = mutableListOf<GraphEdgeElementDto>()
        for (i in 1..12) {
            nodes += node("d1_$i", "BankAccount", "100000$i", violation = i <= 3)
            edges += edge("root", "d1_$i", "TARGETS_ACCOUNT")
        }
        for (i in 1..12) {
            nodes += node("d2_$i", "Domain", "site$i.vn", violation = i > 8)
            edges += edge("d1_1", "d2_$i", "TARGETS_DOMAIN")
        }

        val graph = EntityGraph.from("0900000001", elements(nodes, edges))
        assertEquals(EntityGraph.MAX_NODES, graph.nodes.size)
        assertEquals(5, graph.hiddenCount)

        val keptIds = graph.nodes.mapTo(HashSet()) { it.id }
        assertTrue("root" in keptIds)
        for (i in 1..12) assertTrue("d1_$i" in keptIds)
        for (i in 9..12) assertTrue("d2_$i" in keptIds)
        assertTrue(graph.edges.all { it.source in keptIds && it.target in keptIds })
    }

    @Test
    fun handlesCyclesSelfLoopsParallelEdgesAndDisconnectedNodesSafely() {
        val raw = elements(
            nodes = listOf(
                node("a", "PhoneNumber", "0911111111"),
                node("b", "BankAccount", "22222222"),
                node("c", "Domain", "loop.vn"),
                node("lone1", "SocialProfile", "fb/lone1", violation = false),
                node("lone2", "ScamReport", "Báo cáo rời", violation = true)
            ),
            edges = listOf(
                edge("a", "a", "LINKED"),
                edge("a", "b", "TARGETS_ACCOUNT"),
                edge("a", "b", "USES_PHONE"),
                edge("b", "c", "TARGETS_DOMAIN"),
                edge("c", "a", "TARGETS_PHONE")
            )
        )

        val graph = EntityGraph.from("0911111111", raw)
        assertEquals(5, graph.nodes.size)
        assertEquals(3, graph.layers.size)
        assertEquals(listOf("a"), graph.layers[0].map { it.id })
        assertEquals(setOf("b", "c"), graph.layers[1].map { it.id }.toSet())
        assertEquals(listOf("lone2", "lone1"), graph.layers[2].map { it.id })
        assertEquals(5, graph.edges.size)
    }

    @Test
    fun emptyOrSingleNodeReportsNoOtherEntities() {
        assertFalse(EntityGraph.from("0900000001", null).hasOtherEntities)
        assertFalse(EntityGraph.from("0900000001", elements(emptyList(), emptyList())).hasOtherEntities)
        val single = EntityGraph.from(
            "0900000001",
            elements(nodes = listOf(node("node_0900000001", "PhoneNumber", "0900000001")))
        )
        assertEquals(1, single.nodes.size)
        assertFalse(single.hasOtherEntities)
        assertEquals("Đồ thị liên kết: 1 thực thể, 0 liên kết", single.summary())
    }

    @Test
    fun controllerIgnoresStaleResponseWhenKeyChanges() {
        val deferreds = HashMap<String, CompletableDeferred<ApiEnvelope<EntityGraphPayloadDto>>>()
        val requested = mutableListOf<String>()
        val api = object : GraphApi {
            override suspend fun entityTree(entityValue: String, maxDepth: Int): ApiEnvelope<EntityGraphPayloadDto> {
                requested += entityValue
                return deferreds.getValue(entityValue).await()
            }
        }
        val dA = CompletableDeferred<ApiEnvelope<EntityGraphPayloadDto>>()
        val dB = CompletableDeferred<ApiEnvelope<EntityGraphPayloadDto>>()
        deferreds["0900000001"] = dA
        deferreds["0900000002"] = dB

        val controller = EntityGraphController(scope, api)
        controller.load("0900000001")
        assertEquals(EntityGraphState.Loading, controller.state.value)

        controller.load("0900000002")
        assertEquals(listOf("0900000001", "0900000002"), requested)

        dB.complete(
            ApiEnvelope(
                true,
                EntityGraphPayloadDto(
                    elements(
                        nodes = listOf(
                            node("b1", "PhoneNumber", "0900000002"),
                            node("b2", "BankAccount", "88888888")
                        ),
                        edges = listOf(edge("b1", "b2", "TARGETS_ACCOUNT"))
                    )
                ),
                null
            )
        )
        dA.complete(
            ApiEnvelope(
                true,
                EntityGraphPayloadDto(elements(nodes = listOf(node("a1", "PhoneNumber", "0900000001")))),
                null
            )
        )

        val ready = controller.state.value as EntityGraphState.Ready
        assertEquals(2, ready.graph.nodes.size)
        assertEquals("0900 000 002", ready.graph.layers[0].single().value)
    }

    @Test
    fun controllerBlocksDuplicateCallsAndRecoversOnRetry() {
        val queue = ArrayDeque<Runnable>()
        val dispatcher = object : CoroutineDispatcher() {
            override fun dispatch(context: CoroutineContext, block: Runnable) {
                queue += block
            }
        }
        var calls = 0
        var shouldFail = true
        val api = object : GraphApi {
            override suspend fun entityTree(entityValue: String, maxDepth: Int): ApiEnvelope<EntityGraphPayloadDto> {
                calls++
                if (shouldFail) throw IOException("offline")
                return ApiEnvelope(
                    true,
                    EntityGraphPayloadDto(
                        elements(
                            nodes = listOf(
                                node("p1", "PhoneNumber", entityValue),
                                node("b1", "BankAccount", "99999999", violation = true)
                            ),
                            edges = listOf(edge("p1", "b1", "USES_ACCOUNT"))
                        )
                    ),
                    null
                )
            }
        }
        val queuedScope = CoroutineScope(SupervisorJob() + dispatcher)
        try {
            val controller = EntityGraphController(queuedScope, api)
            controller.load("0900000001")
            controller.load("0900000001")
            controller.retry()
            while (queue.isNotEmpty()) queue.removeFirst().run()

            assertEquals(1, calls)
            assertEquals(EntityGraphState.Failed(ApiError.NETWORK), controller.state.value)

            shouldFail = false
            controller.retry()
            controller.retry()
            while (queue.isNotEmpty()) queue.removeFirst().run()

            assertEquals(2, calls)
            val ready = controller.state.value as EntityGraphState.Ready
            assertTrue(ready.graph.hasOtherEntities)
        } finally {
            queuedScope.cancel()
        }
    }

    @Test
    fun controllerUsesApiErrorMessagesForHttpErrorsAndServerFalseEnvelope() {
        val httpApi = object : GraphApi {
            override suspend fun entityTree(entityValue: String, maxDepth: Int): ApiEnvelope<EntityGraphPayloadDto> {
                throw HttpException(Response.error<Any>(500, "{}".toResponseBody()))
            }
        }
        val c1 = EntityGraphController(scope, httpApi)
        c1.load("0900000001")
        assertEquals(EntityGraphState.Failed(ApiError.SERVER), c1.state.value)

        val falseApi = object : GraphApi {
            override suspend fun entityTree(entityValue: String, maxDepth: Int): ApiEnvelope<EntityGraphPayloadDto> =
                ApiEnvelope(false, null, "Không tìm thấy dữ liệu.")
        }
        val c2 = EntityGraphController(scope, falseApi)
        c2.load("0900000001")
        assertEquals(EntityGraphState.Failed("Không tìm thấy dữ liệu."), c2.state.value)

        val unexpectedApi = object : GraphApi {
            override suspend fun entityTree(entityValue: String, maxDepth: Int): ApiEnvelope<EntityGraphPayloadDto> {
                throw IllegalStateException("internal error")
            }
        }
        val c3 = EntityGraphController(scope, unexpectedApi)
        c3.load("0900000001")
        assertEquals(EntityGraphState.Failed(EntityGraphController.FALLBACK_ERROR), c3.state.value)

        val blankController = EntityGraphController(scope, httpApi)
        blankController.load("   ")
        assertEquals(EntityGraphState.Ready(EntityGraph.EMPTY), blankController.state.value)
    }

    @Test
    fun controllerDoesNotSwallowCancellation() {
        val pending = CompletableDeferred<ApiEnvelope<EntityGraphPayloadDto>>()
        val api = object : GraphApi {
            override suspend fun entityTree(entityValue: String, maxDepth: Int): ApiEnvelope<EntityGraphPayloadDto> =
                pending.await()
        }
        val cancellableScope = CoroutineScope(SupervisorJob() + Dispatchers.Unconfined)
        val controller = EntityGraphController(cancellableScope, api)
        controller.load("0900000001")
        assertEquals(EntityGraphState.Loading, controller.state.value)
        cancellableScope.cancel()
        assertEquals(EntityGraphState.Loading, controller.state.value)
    }
}
