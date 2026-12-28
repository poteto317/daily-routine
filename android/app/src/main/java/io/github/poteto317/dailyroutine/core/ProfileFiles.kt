package io.github.poteto317.dailyroutine.core

import android.content.Context
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.nio.file.StandardCopyOption.REPLACE_EXISTING
import java.security.MessageDigest

/** ファイル名にユーザー入力を使わず、Firebase UID ごとにアプリの非公開領域に分離する。 */
class ProfileFiles(context: Context) {
    private val root = context.noBackupFilesDir

    fun open(uid: String): ProfileStore {
        require(uid.isNotBlank())
        val key = MessageDigest.getInstance("SHA-256").digest(uid.toByteArray()).joinToString("") { "%02x".format(it) }
        val path = File(root, "profile-$key.json")
        val profile = if (path.exists()) Profile.decode(path.readText()) else Profile.initial()
        return ProfileStore(profile) { text -> writeProfile(path, text) }
    }

    /** 一時ファイルを同じディレクトリに保存し、置き換えの失敗も呼び出し元に伝える。 */
    private fun writeProfile(path: File, text: String) {
        val pending = File.createTempFile("profile-", ".tmp", root)
        try {
            pending.outputStream().use { output ->
                output.write(text.toByteArray())
                output.fd.sync()
            }
            Files.move(pending.toPath(), path.toPath(), ATOMIC_MOVE, REPLACE_EXISTING)
        } finally {
            pending.delete()
        }
    }
}
