package vn.edu.hcmus.smartguard.ui.report

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.water.WaterSegmented

@Composable
fun ReportTab(controller: ReportController) {
    val focusManager = LocalFocusManager.current
    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        WaterSegmented(
            options = ReportSection.entries.map { it.label },
            selected = controller.section.ordinal,
            onSelect = { index ->
                focusManager.clearFocus()
                controller.selectSection(ReportSection.entries[index])
            }
        )
        when (controller.section) {
            ReportSection.REPORT -> ReportWizard(controller)
            ReportSection.DISPUTE -> DisputePane(controller)
        }
    }
}
