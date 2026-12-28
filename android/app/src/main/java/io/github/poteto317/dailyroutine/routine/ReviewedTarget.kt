package io.github.poteto317.dailyroutine.routine

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import io.github.poteto317.dailyroutine.core.reviewTag
import io.github.poteto317.dailyroutine.ui.Action
import org.json.JSONArray
import org.json.JSONObject

/** 本文は表示中のデータから解決し、ユーザーが選択した版と一致する間だけ操作を許す。 */
internal data class ReviewedTarget(val id: String?, val tag: String) : java.io.Serializable {
    companion object {
        val New = ReviewedTarget(null, "")
        fun preset(row: JSONObject) = ReviewedTarget(row.string("id"), reviewTag(row))
        fun routine(row: RoutineRow, rows: List<RoutineRow>) = ReviewedTarget(row.id, row.groupIn(rows).tag())
    }
}

private fun RoutineRow.groupIn(rows: List<RoutineRow>) =
    listOf(this) + rows.filter { it.group == group && it.id != id }

internal fun List<RoutineRow>.tag() = reviewTag(JSONArray(map { it.json }))

@Composable
internal fun ReviewedTarget.WithGroup(
    rows: List<RoutineRow>, close: () -> Unit, content: @Composable (List<RoutineRow>) -> Unit,
) {
    val group = remember(rows, this) {
        if (id == null) emptyList()
        else rows.singleOrNull { it.id == id }?.groupIn(rows)?.takeIf { it.tag() == tag }
    }
    if (group == null) ChangedDialog(close) else content(group)
}

@Composable
internal fun ReviewedTarget.WithPreset(
    presets: List<JSONObject>, close: () -> Unit, content: @Composable (JSONObject) -> Unit,
) {
    val preset = remember(presets, this) {
        presets.singleOrNull { it.string("id") == id }?.takeIf { reviewTag(it) == tag }
    }
    if (preset == null) ChangedDialog(close) else content(preset)
}

@Composable
internal fun ChangedDialog(close: () -> Unit) {
    AlertDialog(
        onDismissRequest = close,
        title = { Text("内容が変更されました") },
        text = { Text("最新の予定とプリセットを確認し、もう一度選んでください。") },
        confirmButton = { Action("閉じる", onClick = close) },
    )
}
