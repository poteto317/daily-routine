package io.github.poteto317.dailyroutine.core

import java.security.MessageDigest
import java.util.Base64

/** 画面を復元するとき、保存済みの本文を Bundle に複製せずに確認時の内容と照合する。 */
internal fun reviewTag(value: Any): String = Base64.getEncoder().encodeToString(
    MessageDigest.getInstance("SHA-256").digest(value.toString().toByteArray()),
)
