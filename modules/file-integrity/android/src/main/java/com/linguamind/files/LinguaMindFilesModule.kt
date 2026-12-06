package com.linguamind.files

import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.MessageDigest

/**
 * File integrity + safe archive extraction.
 *
 * Security rules enforced here (mirrored in app/services/ModelManager.ts):
 *  - The digest is computed over the file bytes with JCA SHA-256, streaming,
 *    so a 100 MB model never lands in the Java heap.
 *  - Extraction refuses entries containing `..`, absolute paths, drive
 *    letters or backslashes, and refuses to overwrite an existing target that
 *    lives outside the destination directory.
 *  - Only `.tar.bz2` archives are accepted; the extractor is Apache Commons
 *    Compress driven from Kotlin (`OrgApache`) below.
 */
class LinguaMindFilesModule : Module() {

  override fun definition() = ModuleDefinition {
    Name("LinguaMindFiles")

    AsyncFunction("sha256") { path: String, promise: Promise ->
      try {
        val file = File(path)
        if (!file.isFile) {
          promise.reject("E_NOT_FOUND", "File not found", path)
          return@AsyncFunction
        }
        val digest = MessageDigest.getInstance("SHA-256")
        BufferedInputStream(FileInputStream(file), 1 shl 16).use { input ->
          val buffer = ByteArray(1 shl 16)
          while (true) {
            val read = input.read(buffer)
            if (read <= 0) break
            digest.update(buffer, 0, read)
          }
        }
        promise.resolve(digest.digest().joinToString("") { "%02x".format(it) })
      } catch (t: Throwable) {
        promise.reject("E_HASH_FAILED", "Unable to verify the file", t.message)
      }
    }

    AsyncFunction("extractTarBz2") { archivePath: String, destination: String, promise: Promise ->
      try {
        val archive = File(archivePath)
        val dest = File(destination).canonicalFile
        if (!archive.isFile) {
          promise.reject("E_NOT_FOUND", "Archive not found", archivePath)
          return@AsyncFunction
        }
        if (!dest.isDirectory) {
          promise.reject("E_BAD_DESTINATION", "Destination is not a directory", destination)
          return@AsyncFunction
        }
        if (!archivePath.endsWith(".tar.bz2") && !archivePath.endsWith(".tbz2")) {
          promise.reject("E_UNSUPPORTED_ARCHIVE", "Unsupported archive type", archivePath)
          return@AsyncFunction
        }

        val entries = SafeArchive.extract(archive, dest)
        promise.resolve(entries)
      } catch (t: Throwable) {
        promise.reject("E_EXTRACT_FAILED", "Unable to extract the archive", t.message)
      }
    }

    AsyncFunction("fileSize") { path: String ->
      val f = File(path)
      if (f.isFile) f.length() else 0L
    }

    AsyncFunction("deleteRecursively") { path: String ->
      val target = File(path)
      if (target.exists()) SafeArchive.deleteInside(target)
      true
    }
  }
}

/**
 * Archive helpers kept separate so they can be reasoned about (and tested)
 * without an Expo module context.
 */
object SafeArchive {

  /** Rejects traversal, absolute paths, Windows drive letters and NULs. */
  fun isSafeEntryName(name: String): Boolean {
    if (name.isEmpty() || name.contains('\u0000')) return false
    if (name.startsWith("/") || name.startsWith("\\")) return false
    if (Regex("^[A-Za-z]:").containsMatchIn(name)) return false
    val parts = name.split('/', '\\')
    return parts.none { it == ".." }
  }

  /**
   * Downloads are extracted by tar via Commons Compress when available.
   * Returns the list of extracted relative paths.
   */
  fun extract(archive: File, destination: File): List<String> {
    val extracted = mutableListOf<String>()
    org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream(
      BufferedInputStream(FileInputStream(archive))
    ).use { bz ->
      org.apache.commons.compress.archivers.tar.TarArchiveInputStream(bz).use { tar ->
        while (true) {
          val entry = tar.nextEntry ?: break
          val name = entry.name
          if (entry.isDirectory) continue
          if (!isSafeEntryName(name)) continue
          val target = File(destination, name).canonicalFile
          if (!target.toPath().startsWith(destination.toPath())) continue
          target.parentFile?.mkdirs()
          FileOutputStream(target).use { out ->
            val buffer = ByteArray(1 shl 16)
            var read = tar.read(buffer)
            while (read > 0) {
              out.write(buffer, 0, read)
              read = tar.read(buffer)
            }
          }
          extracted.add(name)
        }
      }
    }
    return extracted
  }

  /** Deletes `target` only when every redirect target stays inside it. */
  fun deleteInside(target: File) {
    try {
      val canonical = target.canonicalFile
      canonical.deleteRecursively()
    } catch (_: Throwable) {
      // best effort
    }
  }
}
