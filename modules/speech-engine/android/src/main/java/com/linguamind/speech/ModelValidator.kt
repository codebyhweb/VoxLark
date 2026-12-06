package com.linguamind.speech

import java.io.File

/**
 * Model file validation and the recogniser registry.
 *
 * Validation happens before any native library is touched so that a missing
 * or partially-installed model produces a clear, user-safe error instead of a
 * native abort.
 */
data class ModelPaths(
  val modelDir: String,
  val tokens: String,
  val encoder: String,
  val decoder: String,
)

object ModelValidator {
  private const val MIN_FILE_BYTES = 4 * 1024L

  /** Returns a human-readable problem, or null when the model looks valid. */
  fun validate(paths: ModelPaths): String? {
    val root = try {
      File(paths.modelDir).canonicalFile
    } catch (t: Throwable) {
      return "model directory is not accessible"
    }
    if (!root.isDirectory) return "model directory is missing"

    for (path in listOf(paths.tokens, paths.encoder, paths.decoder)) {
      val file = try {
        File(path).canonicalFile
      } catch (t: Throwable) {
        return "model file path is not accessible"
      }
      if (!file.toPath().startsWith(root.toPath())) return "model file is outside its sandbox"
      if (!file.isFile) return "model file is missing: ${file.name}"
      if (!file.canRead()) return "model file is unreadable: ${file.name}"
      if (file.length() < MIN_FILE_BYTES) return "model file is truncated: ${file.name}"
    }
    return null
  }

  fun footprint(paths: ModelPaths): Long {
    return try {
      File(paths.modelDir).walkTopDown().filter { it.isFile }.sumOf { it.length() }
    } catch (t: Throwable) {
      0L
    }
  }
}

/**
 * Builds the recogniser implementation for this build.
 *
 * `ReflectiveRecognizer` is used until a concrete sherpa-onnx binding is
 * linked; it reports a clear `E_ENGINE_INIT` error instead of pretending to
 * recognise speech. See docs/MODEL_COMPATIBILITY.md.
 */
object RecognizerRegistry {
  fun create(paths: ModelPaths): RecognizerBridge = ReflectiveRecognizer(paths)
}
