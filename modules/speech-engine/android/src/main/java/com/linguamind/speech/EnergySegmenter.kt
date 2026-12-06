package com.linguamind.speech

import kotlin.math.sqrt

/**
 * Energy-based segmenter. Emits a segment after `minSilenceMs` of quiet audio,
 * honouring a minimum and maximum utterance length.
 *
 * This is the fallback when the Silero VAD model is not installed. It is
 * deliberately simple and predictable: no adaptive noise tracking that could
 * drift during a long silent stretch, just a fixed floor that is above typical
 * phone microphone self-noise.
 */
class EnergySegmenter(
  private val sampleRate: Int = AudioCapture.SAMPLE_RATE,
  private val minSpeechMs: Int = 250,
  private val minSilenceMs: Int = 600,
  private val maxSegmentMs: Int = 15_000,
) {
  private val speechThreshold = 0.0095

  private val maxSamples = sampleRate * maxSegmentMs / 1000
  private val silenceSamples = sampleRate * minSilenceMs / 1000
  private val minSpeechSamples = sampleRate * minSpeechMs / 1000

  private var buffer = FloatArray(0)
  private var silenceRun = 0
  private var speechRun = 0
  private var utteranceStartMs = 0L
  private var totalMs = 0L

  /** Returns a finished segment when speech ends, otherwise null. */
  fun push(samples: FloatArray): Segment? {
    buffer = concat(buffer, samples)
    totalMs += samples.size * 1000L / sampleRate

    var sumSq = 0.0
    for (s in samples) sumSq += s.toDouble() * s
    val rms = sqrt(sumSq / maxOf(1, samples.size))
    val isSpeech = rms > speechThreshold

    if (isSpeech) {
      if (speechRun == 0) {
        utteranceStartMs = totalMs - samples.size * 1000L / sampleRate
      }
      speechRun += samples.size
      silenceRun = 0
    } else if (speechRun > 0) {
      silenceRun += samples.size
    }

    // Trim leading silence so the recogniser is not fed noise forever.
    if (speechRun == 0 && buffer.size > sampleRate / 2) {
      buffer = buffer.copyOfRange(buffer.size - sampleRate / 2, buffer.size)
    }

    val enoughSpeech = speechRun >= minSpeechSamples
    val ended = enoughSpeech && silenceRun >= silenceSamples
    val tooLong = buffer.size >= maxSamples

    if ((ended || tooLong) && enoughSpeech) {
      val segment = Segment(utteranceStartMs, totalMs, buffer.copyOf(), sampleRate)
      reset()
      return segment
    }
    if (!enoughSpeech && buffer.size >= maxSamples) {
      // Nothing but noise for 15 s: drop it instead of decoding.
      reset()
    }
    return null
  }

  fun reset() {
    buffer = FloatArray(0)
    speechRun = 0
    silenceRun = 0
    utteranceStartMs = totalMs
  }

  private fun concat(a: FloatArray, b: FloatArray): FloatArray {
    if (a.isEmpty()) return b.copyOf()
    val out = FloatArray(a.size + b.size)
    a.copyInto(out, 0)
    b.copyInto(out, a.size)
    return out
  }
}
