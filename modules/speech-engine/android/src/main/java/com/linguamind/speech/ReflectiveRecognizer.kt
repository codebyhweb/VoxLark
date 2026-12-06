package com.linguamind.speech

/**
 * Recogniser implementation used when no native inference runtime is linked.
 *
 * It is honest on purpose: rather than returning fabricated transcripts it
 * fails fast with a message that tells the developer exactly what to do.
 * Replacing this class with a sherpa-onnx `OfflineRecognizer` is the single
 * integration point (see docs/MODEL_COMPATIBILITY.md).
 */
class ReflectiveRecognizer(private val paths: ModelPaths) : RecognizerBridge {

  private var loaded = false

  override val isLoaded: Boolean get() = loaded

  override fun load(numThreads: Int, language: String): Long {
    val problem = ModelValidator.validate(paths)
    if (problem != null) {
      throw IllegalStateException(problem)
    }
    throw IllegalStateException(
      "No offline recogniser runtime is linked into this build. " +
        "Add the sherpa-onnx dependency to modules/speech-engine/android/build.gradle " +
        "and implement RecognizerBridge (see docs/MODEL_COMPATIBILITY.md)."
    )
  }

  override fun decode(samples: FloatArray, sampleRate: Int): DecodeResult {
    throw IllegalStateException("recogniser is not loaded")
  }

  override fun release() {
    loaded = false
  }
}
