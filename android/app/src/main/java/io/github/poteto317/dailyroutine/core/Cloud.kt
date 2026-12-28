package io.github.poteto317.dailyroutine.core

import com.google.firebase.functions.FirebaseFunctions
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject

/** Callable の引数に JSONObject.NULL や端末専用の型を持ち込まない。 */
internal fun JSONObject.cloudFields(): Map<String, Any?> =
    keys().asSequence().associateWith { cloudValue(get(it)) }

private fun cloudValue(raw: Any): Any? = when {
    raw === JSONObject.NULL -> null
    raw is JSONObject -> raw.cloudFields()
    raw is JSONArray -> (0 until raw.length()).map { cloudValue(raw.get(it)) }
    raw is Number || raw is String || raw is Boolean -> raw
    else -> error("送信できないデータ形式です。")
}

internal fun cloudResult(value: Any?): JSONObject? = when (value) {
    null -> null
    is Map<*, *> -> json("result" to value).getJSONObject("result")
    else -> error("応答の形式が正しくありません。")
}

suspend fun callCloud(name: String, payload: JSONObject): JSONObject? = withTimeout(30_000) {
    val function = FirebaseFunctions.getInstance("asia-northeast1").getHttpsCallable(name)
    function.setTimeout(30, TimeUnit.SECONDS)
    cloudResult(function.call(payload.cloudFields()).await().data)
}
