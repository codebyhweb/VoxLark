package com.linguamind.speech

import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import kotlin.math.sqrt

/**
 * Captures 16 kHz mono PCM16 from the microphone on a dedicated high-priority
 * thread and hands float samples ([-1, 1]) to a consumer.
 *
 * Design notes:
 *  - Uses AudioRecord directly (VOICE_RECOGNITION source, which disables
 *    aggressive AGC/noise suppression where the OEM allows it).
 *  - Bounded read buffer keeps memory flat (~250 ms of audio at a time).
 *  - `stop()` is idempotent and releases the AudioRecord exactly once.
 */
class AudioCapture(
  private val context: Context,
  private val consumer: (FloatArray) -> Unit,
) {
  companion object {
    const val SAMPLE_RATE = 16_000
    private const val BUFFER_SECONDS = 0.25
  }

  private var thread: Thread? = null
  private var record: AudioRecord? = null
  @Volatile private var running = false
  @Volatile private var paused = false
  @Volatile private var lastRms = 0.0

  val isRunning: Boolean get() = running
  fun currentLevel(): Double = lastRms

  @Synchronized
  fun start() {
    if (running) return
    context.enforceCallingOrSelfPermission(
      android.Manifest.permission.RECORD_AUDIO,
      "Microphone permission is required to listen."
    )
    val minBuffer = AudioRecord.getMinBufferSize(
      SAMPLE_RATE,
      AudioFormat.CHANNEL_IN_MONO,
      AudioFormat.ENCODING_PCM_16BIT,
    )
    if (minBuffer <= 0) {
      throw IllegalStateException("microphone unavailable on this device")
    }
    val bufferBytes = maxOf(minBuffer, (SAMPLE_RATE * BUFFER_SECONDS * 2).toInt())
    val recorder = AudioRecord(
      MediaRecorder.AudioSource.VOICE_RECOGNITION,
      SAMPLE_RATE,
      AudioFormat.CHANNEL_IN_MONO,
      AudioFormat.ENCODING_PCM_16BIT,
      bufferBytes,
    )
    if (recorder.state != AudioRecord.STATE_INITIALIZED) {
      recorder.release()
      throw IllegalStateException("microphone busy: AudioRecord not initialised")
    }
    record = recorder
    running = true
    paused = false
    recorder.startRecording()
    thread = Thread({ loop(recorder, minBuffer) }, "lm-audio").apply {
      priority = Thread.MAX_PRIORITY
      start()
    }
  }

  fun pause() {
    paused = true
  }

  fun resume() {
    paused = false
  }

  @Synchronized
  fun stop() {
    if (!running) return
    running = false
    try {
      record?.stop()
    } catch (_: IllegalStateException) {
      // already stopped
    }
    thread?.join(1_000)
    thread = null
    record?.release()
    record = null
    lastRms = 0.0
  }

  private fun loop(recorder: AudioRecord, frameBytes: Int) {
    android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_AUDIO)
    val buffer = ShortArray(frameBytes / 2)
    while (running) {
      if (paused) {
        Thread.sleep(20)
        continue
      }
      val read = recorder.read(buffer, 0, buffer.size)
      if (read <= 0) continue
      val floats = FloatArray(read)
      var sumSq = 0.0
      for (i in 0 until read) {
        val v = buffer[i] / 32768.0f
        floats[i] = v
        sumSq += (v * v).toDouble()
      }
      lastRms = sqrt(sumSq / read)
      try {
        consumer(floats)
      } catch (_: Throwable) {
        // A consumer failure must never kill the capture thread.
      }
    }
  }
}
