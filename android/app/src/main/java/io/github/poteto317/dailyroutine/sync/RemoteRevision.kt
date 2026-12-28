package io.github.poteto317.dailyroutine.sync

import java.security.MessageDigest
import java.util.Base64

/** API 履歴の昇格では時刻と端末 ID が戻っても、月別記録は別の版のまま残る。 */
internal data class RemoteRevision(val version: RemoteVersion, val contentTag: String)

/** 同期対象だけを端末で照合する。マップの順序と Firestore の整数・実数の違いは無視する。 */
internal fun Fields.contentTag(): String {
    val digest = MessageDigest.getInstance("SHA-256")
    fun emit(token: String) = digest.update(token.toByteArray())
    fun append(value: Any?) {
        when (value) {
            null -> emit("null")
            is Boolean -> emit(value.toString())
            is Number -> emit(value.toString().toBigDecimal().stripTrailingZeros().toString())
            is String -> emit(org.json.JSONObject.quote(value))
            is Map<*, *> -> {
                emit("{")
                for ((key, item) in value.asFields().toSortedMap()) {
                    append(key)
                    emit(":")
                    append(item)
                    emit(",")
                }
                emit("}")
            }
            is List<*> -> {
                emit("[")
                for (item in value) {
                    append(item)
                    emit(",")
                }
                emit("]")
            }
            else -> throw IllegalArgumentException("同期データの形式が正しくありません。")
        }
    }
    append(this)
    return Base64.getEncoder().encodeToString(digest.digest())
}
