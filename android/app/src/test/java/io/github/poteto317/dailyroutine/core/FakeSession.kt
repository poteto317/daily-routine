package io.github.poteto317.dailyroutine.core

import java.time.LocalDateTime
import org.json.JSONObject

internal class FakeSession : Session {
    override val data = emptyPayload()
    override val local = JSONObject()
    override val uid = "test"
    override val email = "user@example.com"
    override val isAnonymous = false
    override val isAdmin = false
    override val now: LocalDateTime = LocalDateTime.of(2026, 12, 28, 9, 0)
    override fun editBoth(change: (data: JSONObject, local: JSONObject) -> Unit) = change(data, local)
    override fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) { data.change(); onSaved() }
    override fun isCurrent() = true
    override fun navigate(page: String) {}
    override fun back() {}
    override fun message(text: String) {}
}
