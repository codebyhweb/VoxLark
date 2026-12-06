package com.linguamind.speech

/**
 * Lifecycle owned by the native side. The JS layer mirrors this in
 * app/context/ListeningProvider.tsx; native state is authoritative so a crash
 * or hot reload can never leave the microphone open forever.
 */
enum class SessionState {
  IDLE,
  LOADING,
  LISTENING,
  PAUSED,
  STOPPED,
  ERROR,
}

/** Speech boundary produced by the segmenter when an utterance ends. */
data class Segment(
  val startMs: Long,
  val endMs: Long,
  val samples: FloatArray,
  val sampleRate: Int,
)

/**
 * Result of one decode. `language` is empty when the recogniser cannot report
 * it; callers must treat that as "unknown", never as English.
 */
data class DecodeResult(val text: String, val language: String)

/**
 * The single seam between the audio pipeline and a concrete recogniser.
 * `SherpaWhisperRecognizer` is the only production implementation; tests use
 * `FakeRecognizer`.
 */
interface RecognizerBridge {
  /** Loads model files. Returns elapsed milliseconds. Throws on failure. */
  fun load(numThreads: Int, language: String): Long
  fun decode(samples: FloatArray, sampleRate: Int): DecodeResult
  fun release()
  val isLoaded: Boolean
}

/**
 * Memory-pressure guard based on ActivityManager / Runtime values.
 * Conservative on purpose: it refuses to load rather than crash the process.
 */
object MemoryGuard {
  const val MIN_HEADROOM_BYTES = 180L * 1024 * 1024

  fun fits(footprintBytes: Long, availableHeapBytes: Long, freeRamBytes: Long): Boolean {
    val heapOk = availableHeapBytes - footprintBytes >= MIN_HEADROOM_BYTES
    val ramOk = freeRamBytes == 0L || freeRamBytes >= footprintBytes + MIN_HEADROOM_BYTES
    return heapOk && ramOk
  }
}
