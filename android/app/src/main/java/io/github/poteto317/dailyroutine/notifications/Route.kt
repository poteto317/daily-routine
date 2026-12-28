package io.github.poteto317.dailyroutine.notifications

import io.github.poteto317.dailyroutine.core.json
import org.json.JSONObject

/** 購読開始・停止のどちらも通信結果が不明な間は端末予約を保留する。 */
internal enum class Route {
    LOCAL, SUBSCRIBING, FCM, UNSUBSCRIBING;

    val device get() = this == LOCAL

    fun request(enable: Boolean) = if (enable) SUBSCRIBING else UNSUBSCRIBING
    fun confirm(success: Boolean): Route = when {
        !success -> this
        this == SUBSCRIBING -> FCM
        this == UNSUBSCRIBING -> LOCAL
        else -> this
    }
}

/** syncRoutines は callable ではない。送信項目は Web と同じ 5 項目に限定する。 */
internal fun subscriptionBody(token: String, rules: List<Rule>): JSONObject {
    require(token.isNotBlank() && rules.size <= 100) { "サーバーで登録できる通知は100件までです。" }
    return json("token" to token, "routines" to rules.map { rule ->
        require(rule.id.length in 1..100 && '/' !in rule.id) {
            "通知の識別子を確認してください。"
        }
        json(
            // 通知ペイロードはバックグラウンドで Android が直接表示する。利用者の予定名を含めない。
            "id" to rule.id, "title" to "登録した予定", "startTime" to rule.startTime,
            "daysOfWeek" to listOf(rule.day), "notificationMinutes" to rule.delay,
        )
    })
}
