package io.github.poteto317.dailyroutine.core

import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatterBuilder
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener

val japan: ZoneId = ZoneId.of("Asia/Tokyo")
private val webTime = DateTimeFormatterBuilder().appendInstant(3).toFormatter()

fun id(): String = UUID.randomUUID().toString()
fun isoNow(): String = webTime.format(Instant.now())
fun JSONObject.obj(key: String): JSONObject = optJSONObject(key) ?: JSONObject()
fun JSONObject.arr(key: String): JSONArray = optJSONArray(key) ?: JSONArray()
fun JSONObject.objects(key: String) = arr(key).objects()
fun JSONArray.objects(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }

fun json(vararg fields: Pair<String, Any?>): JSONObject = JSONObject().apply {
    for ((key, value) in fields) put(key, asJson(value))
}

private fun asJson(value: Any?): Any = when (value) {
    null -> JSONObject.NULL
    is Map<*, *> -> JSONObject().apply { value.forEach { (k, v) -> put(k as String, asJson(v)) } }
    is Iterable<*> -> JSONArray().apply { value.forEach { put(asJson(it)) } }
    is Array<*> -> asJson(value.asList())
    else -> value
}

fun JSONObject.copyJson(): JSONObject = JSONObject().also { target ->
    keys().forEach { key -> target.put(key, deepCopy(get(key))) }
}

private fun deepCopy(value: Any): Any = when (value) {
    is JSONObject -> value.copyJson()
    is JSONArray -> JSONArray().apply { repeat(value.length()) { put(deepCopy(value.get(it))) } }
    else -> value
}

internal fun sameJson(a: Any, b: Any): Boolean = when {
    a === b -> true
    // Firestore の整数は Long、端末の JSON は値によって Int になる。
    a is Number && b is Number -> a == b || a.toString().toBigDecimal().compareTo(b.toString().toBigDecimal()) == 0
    a is JSONObject && b is JSONObject -> a.length() == b.length() &&
        a.keys().asSequence().all { b.has(it) && sameJson(a.get(it), b.get(it)) }
    a is JSONArray && b is JSONArray -> a.length() == b.length() &&
        (0 until a.length()).all { sameJson(a.get(it), b.get(it)) }
    else -> a == b
}

internal fun readBackupJson(raw: String): JSONObject {
    // Android の JSONTokener が深い入力を再帰的に展開する前に上限を設ける。
    var depth = 0
    var quoted = false
    var escaped = false
    for (ch in raw) {
        when {
            escaped -> escaped = false
            quoted && ch == '\\' -> escaped = true
            ch == '"' -> quoted = !quoted
            quoted -> Unit
            ch == '[' || ch == '{' -> require(++depth <= 64)
            ch == ']' || ch == '}' -> require(--depth >= 0)
        }
    }
    require(depth == 0 && !quoted)
    val reader = JSONTokener(raw)
    val root = reader.nextValue() as? JSONObject ?: error("JSON の形式が正しくありません。")
    require(reader.nextClean() == '\u0000')
    return root
}
