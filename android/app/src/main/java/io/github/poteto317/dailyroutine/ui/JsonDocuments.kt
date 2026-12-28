package io.github.poteto317.dailyroutine.ui

import android.content.ContentResolver
import android.net.Uri
import java.io.InputStream
import java.io.OutputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext

internal fun InputStream.readJsonText(limit: Int): String =
    readLimited(limit).decodeToString(throwOnInvalidSequence = true).removePrefix("\uFEFF")

internal suspend fun <T> ContentResolver.readJson(
    uri: Uri, limit: Int, current: () -> Boolean, parse: (String) -> T,
): T = withContext(Dispatchers.IO) {
    require(uri.scheme == ContentResolver.SCHEME_CONTENT)
    check(current())
    val text = requireNotNull(openInputStream(uri)).use { it.readJsonText(limit) }
    ensureActive()
    check(current())
    parse(text)
}

internal suspend fun ContentResolver.writeJson(uri: Uri, current: () -> Boolean, export: () -> String) {
    require(uri.scheme == ContentResolver.SCHEME_CONTENT)
    writeJsonText(current, export) { openOutputStream(uri, "wt") }
}

/** 出力先を開くと既存のファイルが空になるため、変換とアカウントの再確認を先に済ませる。 */
internal suspend fun writeJsonText(
    current: () -> Boolean, export: suspend () -> String, open: () -> OutputStream?,
) = withContext(Dispatchers.IO) {
    check(current())
    val text = export()
    require(text.isNotBlank())
    val bytes = text.toByteArray()
    ensureActive()
    check(current())
    requireNotNull(open()).use { it.write(bytes) }
}
