package vn.edu.hcmus.smartguard.ui.graph

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.hypot
import vn.edu.hcmus.smartguard.domain.EntityGraph
import vn.edu.hcmus.smartguard.domain.EntityGraphController
import vn.edu.hcmus.smartguard.domain.EntityGraphState
import vn.edu.hcmus.smartguard.domain.GraphEdge
import vn.edu.hcmus.smartguard.domain.GraphNode
import vn.edu.hcmus.smartguard.domain.RiskTone
import vn.edu.hcmus.smartguard.ui.home.orb
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.NavyOrb
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterIcons

@Composable
fun EntityGraphView(key: String, modifier: Modifier = Modifier) {
    val scope = rememberCoroutineScope()
    val controller = remember(scope) { EntityGraphController(scope) }
    LaunchedEffect(controller, key) { controller.load(key) }
    val state by controller.state.collectAsState()

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        when (val current = state) {
            EntityGraphState.Loading -> LoadingRow()
            is EntityGraphState.Failed -> FailedBlock(current.message, controller::retry)
            is EntityGraphState.Ready -> {
                if (!current.graph.hasOtherEntities) {
                    Text(
                        "Chưa thấy liên kết nào với thực thể khác.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Water.Ink2
                    )
                } else {
                    GraphLegend()
                    GraphDiagram(current.graph)
                    LinkList(current.graph)
                    if (current.graph.hiddenCount > 0) {
                        Text(
                            "Còn ${current.graph.hiddenCount} mục chưa hiển thị.",
                            style = MaterialTheme.typography.labelSmall,
                            color = Water.Ink2
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun LoadingRow() {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .semantics { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        CircularProgressIndicator(
            modifier = Modifier.size(18.dp),
            strokeWidth = 2.dp,
            color = Water.Link
        )
        Text(
            "Đang tải đồ thị…",
            style = MaterialTheme.typography.bodyMedium,
            color = Water.Ink2
        )
    }
}

@Composable
private fun FailedBlock(detail: String, onRetry: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .semantics { liveRegion = LiveRegionMode.Polite },
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(
            EntityGraphController.FALLBACK_ERROR,
            style = MaterialTheme.typography.bodyMedium,
            color = Water.Ink
        )
        if (detail != EntityGraphController.FALLBACK_ERROR) {
            Text(
                detail,
                style = MaterialTheme.typography.labelSmall,
                color = Water.Ink2
            )
        }
        WaterButton(
            text = "Thử lại",
            onClick = onRetry,
            kind = WaterButtonKind.Soft
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun GraphLegend() {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(18.dp)
                    .clip(CircleShape)
                    .background(RiskTone.CRITICAL.orb().mid),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    WaterIcons.Warning,
                    contentDescription = null,
                    tint = Color.White,
                    modifier = Modifier.size(11.dp)
                )
            }
            Text("Đã bị tố cáo", style = MaterialTheme.typography.labelSmall, color = Water.Ink)
        }
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(18.dp)
                    .clip(CircleShape)
                    .background(Water.Sheet)
                    .border(1.5.dp, Water.Link, CircleShape)
            )
            Text("Thực thể liên quan", style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
        }
    }
}

@Composable
private fun GraphDiagram(graph: EntityGraph) {
    var origin by remember(graph) { mutableStateOf<Offset?>(null) }
    val centers = remember(graph) { mutableStateMapOf<String, Offset>() }
    val violationIds = remember(graph) {
        graph.nodes.filter { it.isViolation }.mapTo(HashSet()) { it.id }
    }
    val edgeGroups = remember(graph) { groupParallelEdges(graph.edges) }
    val summary = remember(graph) { graph.summary() }

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxWidth()
            .clearAndSetSemantics { contentDescription = summary }
    ) {
        val viewportWidth = maxWidth
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
        ) {
            Box(
                modifier = Modifier
                    .widthIn(min = viewportWidth)
                    .onGloballyPositioned { origin = it.positionInRoot() }
                    .padding(horizontal = 8.dp, vertical = 12.dp)
            ) {
                val linkInk = Water.Link
                Canvas(modifier = Modifier.matchParentSize()) {
                    val base = origin ?: return@Canvas
                    val strokeWidth = 2.dp.toPx()
                    val sameLayerLift = 28.dp.toPx()
                    val parallelSpread = 26.dp.toPx()
                    val selfLoopRadius = 18.dp.toPx()
                    val dangerStroke = RiskTone.CRITICAL.orb().mid.copy(alpha = 0.72f)
                    val normalStroke = linkInk.copy(alpha = 0.55f)

                    for (group in edgeGroups) {
                        val size = group.size
                        for (index in group.indices) {
                            val edge = group[index]
                            val startAbs = centers[edge.source] ?: continue
                            val endAbs = centers[edge.target] ?: continue
                            val start = Offset(startAbs.x - base.x, startAbs.y - base.y)
                            val end = Offset(endAbs.x - base.x, endAbs.y - base.y)
                            val color = if (edge.source in violationIds || edge.target in violationIds) {
                                dangerStroke
                            } else {
                                normalStroke
                            }

                            if (edge.source == edge.target) {
                                drawCircle(
                                    color = color,
                                    radius = selfLoopRadius,
                                    center = Offset(start.x + selfLoopRadius * 0.8f, start.y - selfLoopRadius * 0.6f),
                                    style = Stroke(width = strokeWidth)
                                )
                                continue
                            }

                            val dx = end.x - start.x
                            val dy = end.y - start.y
                            val distance = hypot(dx, dy)
                            if (distance < 1f) continue

                            val sameLayer = abs(dy) < 4f
                            if (size == 1 && !sameLayer) {
                                drawLine(
                                    color = color,
                                    start = start,
                                    end = end,
                                    strokeWidth = strokeWidth,
                                    cap = StrokeCap.Round
                                )
                            } else {
                                val (canonStart, canonEnd) = if (edge.source <= edge.target) start to end else end to start
                                val cdx = canonEnd.x - canonStart.x
                                val cdy = canonEnd.y - canonStart.y
                                val cdist = hypot(cdx, cdy).coerceAtLeast(1f)
                                val nx = -cdy / cdist
                                val ny = cdx / cdist
                                val offsetIndex = index - (size - 1) / 2f
                                val curveOffset = if (sameLayer) {
                                    offsetIndex * parallelSpread - sameLayerLift
                                } else {
                                    offsetIndex * parallelSpread
                                }
                                val midX = (start.x + end.x) / 2f
                                val midY = (start.y + end.y) / 2f
                                val control = if (sameLayer) {
                                    Offset(midX, midY + curveOffset)
                                } else {
                                    Offset(midX + nx * curveOffset, midY + ny * curveOffset)
                                }
                                val path = Path().apply {
                                    moveTo(start.x, start.y)
                                    quadraticBezierTo(control.x, control.y, end.x, end.y)
                                }
                                drawPath(
                                    path = path,
                                    color = color,
                                    style = Stroke(width = strokeWidth, cap = StrokeCap.Round)
                                )
                            }
                        }
                    }
                }

                Column(
                    modifier = Modifier.align(Alignment.Center),
                    verticalArrangement = Arrangement.spacedBy(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    for (layer in graph.layers) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterHorizontally),
                            verticalAlignment = Alignment.Top
                        ) {
                            for (node in layer) {
                                GraphNodeTile(
                                    node = node,
                                    onCirclePositioned = { center ->
                                        if (centers[node.id] != center) {
                                            centers[node.id] = center
                                        }
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun GraphNodeTile(
    node: GraphNode,
    onCirclePositioned: (Offset) -> Unit
) {
    val circleFill = when {
        node.isViolation -> RiskTone.CRITICAL.orb().mid
        node.isRoot -> NavyOrb.mid
        else -> Water.Sheet
    }
    val circleBorder = when {
        node.isViolation -> RiskTone.CRITICAL.orb().low
        else -> Water.Link
    }
    val iconTint = if (node.isViolation || node.isRoot) Color.White else Water.Link
    val icon = if (node.isViolation) WaterIcons.Warning else iconForType(node.type)

    Column(
        modifier = Modifier.widthIn(min = 104.dp, max = 148.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Box(
            modifier = Modifier
                .size(48.dp)
                .onGloballyPositioned { coords ->
                    val topLeft = coords.positionInRoot()
                    onCirclePositioned(
                        Offset(
                            topLeft.x + coords.size.width / 2f,
                            topLeft.y + coords.size.height / 2f
                        )
                    )
                }
                .clip(CircleShape)
                .background(circleFill)
                .border(2.dp, circleBorder, CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                icon,
                contentDescription = null,
                tint = iconTint,
                modifier = Modifier.size(22.dp)
            )
        }
        Column(
            modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(Water.Sheet).padding(horizontal = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Text(
                node.label,
                style = MaterialTheme.typography.labelSmall,
                color = Water.Ink2,
                textAlign = TextAlign.Center
            )
            Text(
                node.value,
                style = MaterialTheme.typography.labelMedium,
                color = Water.Ink,
                textAlign = TextAlign.Center
            )
            if (node.isViolation) {
                Text(
                    "Đã bị tố cáo",
                    style = MaterialTheme.typography.labelSmall,
                    color = Water.Danger,
                    textAlign = TextAlign.Center
                )
            }
        }
    }
}

@Composable
private fun LinkList(graph: EntityGraph) {
    val links = remember(graph) { graph.links() }
    if (links.isEmpty()) return
    Column(modifier = Modifier.fillMaxWidth()) {
        links.forEachIndexed { index, link ->
            if (index > 0) HorizontalDivider(color = Water.Hairline)
            Text(
                link.text,
                style = MaterialTheme.typography.bodyMedium,
                color = Water.Ink,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp)
            )
        }
    }
}

private fun iconForType(type: String): ImageVector = when (type) {
    "PhoneNumber" -> WaterIcons.Phone
    "BankAccount" -> WaterIcons.Card
    "Domain" -> WaterIcons.External
    "SocialProfile" -> WaterIcons.User
    "ScamReport" -> WaterIcons.Flag
    "ImageHash" -> WaterIcons.Image
    else -> WaterIcons.Search
}

private fun groupParallelEdges(edges: List<GraphEdge>): List<List<GraphEdge>> {
    val grouped = LinkedHashMap<Pair<String, String>, MutableList<GraphEdge>>()
    for (edge in edges) {
        val pair = if (edge.source <= edge.target) edge.source to edge.target else edge.target to edge.source
        grouped.getOrPut(pair) { ArrayList() }.add(edge)
    }
    return grouped.values.toList()
}
