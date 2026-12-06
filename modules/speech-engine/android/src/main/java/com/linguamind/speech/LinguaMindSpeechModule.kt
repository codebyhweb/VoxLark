package com.linguamind.speech

import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File

class PathsRecord : Record {
  @Field var modelDir: String = ""
  @Field var tokens: String = ""
  @Field var encoder: String = ""
  @Field var decoder: String = ""
}

class OptionsRecord : Record {
  @Field var numThreads: Int = 2
  @Field var vadThreshold: Double = 0.5
  @Field var vadMinSilenceMs: Int = 600
  @Field var vadMinSpeechMs: Int = 250
  @Field var language: String = ""
}

/**
 * Native façade for offline recognition.
 *
 * Threading model:
 *  - `startListening` starts [AudioCapture]; frames are pushed to
 *    [EnergySegmenter] on the capture thread.
 *  - When a segment ends, samples are handed to a single background handler
 *    thread so decoding never blocks audio (which would drop frames).
 *  - Results are emitted as expo module events: onPartial, onFinal, onLevel,
 *    onState, onError.
 *
 * Nothing here talks to the network. The recogniser is the only component that
 * ever sees audio, and it is released on stop/destroy.
 */
class LinguaMindSpeechModule : Module() {
  private var recognizer: RecognizerBridge? = null
  private var modelPaths: ModelPaths? = null
  private var capture: AudioCapture? = null
  private var segmenter = EnergySegmenter()
  private var state = SessionState.IDLE
  private var decoderThread: android.os.HandlerThread? = null
  private var lastLevelSentMs = 0L
  private var sessionStartMs = 0L

  override fun definition() = ModuleDefinition {
    Name("LinguaMindSpeech")

    Events("onPartial", "onFinal", "onLevel", "onState", "onError")

    AsyncFunction("isAvailable") {
      // The module is available when the microphone API is present and the
      // recogniser can be constructed. It does NOT imply a model is installed.
      SpeechEnvironment.supportedAbi
    }

    AsyncFunction("loadModel") { pathsRecord: PathsRecord, options: OptionsRecord, promise: Promise ->
      try {
        val paths = ModelPaths(
          modelDir = pathsRecord.modelDir,
          tokens = pathsRecord.tokens,
          encoder = pathsRecord.encoder,
          decoder = pathsRecord.decoder,
        )
        ModelValidator.validate(paths)?.let { problem ->
          promise.reject("E_MODEL_INVALID", "The speech model is damaged. Please reinstall it.", problem)
          return@AsyncFunction
        }

        val context = appContext.reactContext
        if (context == null) {
          promise.reject("E_ENGINE_INIT", "The app is still starting. Try again in a moment.", null)
          return@AsyncFunction
        }

        val footprint = ModelValidator.footprint(paths)
        val headroom = MemoryInfo.heapHeadroomBytes()
        val freeRam = MemoryInfo.freeRamBytes()
        if (!MemoryGuard.fits(footprint, headroom, freeRam)) {
          promise.reject(
            "E_LOW_MEMORY",
            "Not enough free memory to load this model. Close other apps and try again.",
            "footprint=$footprint headroom=$headroom freeRam=$freeRam",
          )
          return@AsyncFunction
        }

        setState(SessionState.LOADING)
        val candidate = RecognizerRegistry.create(paths)
        val loadedMs = candidate.load(options.numThreads.coerceIn(1, 4), options.language)
        recognizer?.release()
        recognizer = candidate
        modelPaths = paths
        setState(SessionState.IDLE)
        promise.resolve(
          mapOf(
            "loadedMs" to loadedMs,
            "abi" to SpeechEnvironment.abiName,
            "memoryClassMb" to (Runtime.getRuntime().maxMemory() / (1024 * 1024)).toInt(),
          ),
        )
      } catch (t: Throwable) {
        fail("E_ENGINE_INIT", "The speech engine could not start on this device.", t)
        promise.reject("E_ENGINE_INIT", "The speech engine could not start on this device.", t.message)
      }
    }

    AsyncFunction("unloadModel") { promise: Promise ->
      try {
        stopCapture()
        recognizer?.release()
        recognizer = null
        setState(SessionState.IDLE)
        promise.resolve(null)
      } catch (t: Throwable) {
        promise.reject("E_STATE", "Could not unload the model.", t.message)
      }
    }

    AsyncFunction("startListening") { promise: Promise ->
      try {
        val engine = recognizer
        if (engine == null || !engine.isLoaded) {
          promise.reject("E_MODEL_MISSING", "Install a speech model before listening.", null)
          return@AsyncFunction
        }
        if (state == SessionState.LISTENING) {
          promise.resolve(null)
          return@AsyncFunction
        }
        if (state == SessionState.PAUSED && capture != null) {
          capture?.resume()
          setState(SessionState.LISTENING)
          promise.resolve(null)
          return@AsyncFunction
        }
        val context = appContext.reactContext ?: throw IllegalStateException("context unavailable")
        startDecoderThread()
        segmenter = EnergySegmenter()
        sessionStartMs = android.os.SystemClock.elapsedRealtime()
        val audio = AudioCapture(context) { samples -> onAudio(samples) }
        capture = audio
        audio.start()
        setState(SessionState.LISTENING)
        promise.resolve(null)
      } catch (t: Throwable) {
        stopCapture()
        val code = errorCodeFor(t)
        fail(code, userMessageFor(code), t)
        promise.reject(code, userMessageFor(code), t.message)
      }
    }

    AsyncFunction("pauseListening") { promise: Promise ->
      if (capture == null) {
        promise.reject("E_STATE", "Listening has already ended.", null)
        return@AsyncFunction
      }
      capture?.pause()
      setState(SessionState.PAUSED)
      promise.resolve(null)
    }

    AsyncFunction("resumeListening") { promise: Promise ->
      if (capture == null) {
        promise.reject("E_STATE", "Listening has already ended.", null)
        return@AsyncFunction
      }
      capture?.resume()
      setState(SessionState.LISTENING)
      promise.resolve(null)
    }

    AsyncFunction("stopListening") { promise: Promise ->
      try {
        stopCapture()
        setState(SessionState.IDLE)
        promise.resolve(null)
      } catch (t: Throwable) {
        promise.reject("E_STATE", "Could not stop listening cleanly.", t.message)
      }
    }

    AsyncFunction("getState") {
      mapOf("state" to state.name.lowercase())
    }

    AsyncFunction("memoryInfo") {
      mapOf(
        "totalPssKb" to MemoryInfo.totalPssKb(),
        "freeRamBytes" to MemoryInfo.freeRamBytes(),
        "abi" to SpeechEnvironment.abiName,
      )
    }

    AsyncFunction("elapsedMs") {
      if (sessionStartMs == 0L) 0L else android.os.SystemClock.elapsedRealtime() - sessionStartMs
    }

    OnDestroy {
      stopCapture()
      decoderThread?.quitSafely()
      decoderThread = null
      recognizer?.release()
      recognizer = null
    }
  }

  // ---- audio pipeline -----------------------------------------------------

  private fun onAudio(samples: FloatArray) {
    if (state != SessionState.LISTENING) return
    val now = android.os.SystemClock.elapsedRealtime()
    if (now - lastLevelSentMs > 120) {
      lastLevelSentMs = now
      sendEvent("onLevel", mapOf("rms" to capture?.currentLevel() ?: 0.0))
    }

    val segment = try {
      segmenter.push(samples)
    } catch (_: Throwable) {
      null
    } ?: return

    val thread = decoderThread ?: return
    android.os.Handler(thread.looper).post { decodeSegment(segment) }
  }

  private fun decodeSegment(segment: Segment) {
    val engine = recognizer ?: return
    try {
      val result = engine.decode(segment.samples, segment.sampleRate)
      if (result.text.isBlank()) return
      sendEvent(
        "onFinal",
        mapOf(
          "text" to result.text,
          "language" to result.language,
          "isFinal" to true,
          "startMs" to segment.startMs.toDouble(),
          "endMs" to segment.endMs.toDouble(),
        ),
      )
    } catch (t: Throwable) {
      fail("E_AUDIO", "Recognition failed for one phrase.", t)
    }
  }

  private fun startDecoderThread() {
    if (decoderThread == null) {
      decoderThread = android.os.HandlerThread("lm-decode").also { it.start() }
    }
  }

  private fun stopCapture() {
    capture?.stop()
    capture = null
    segmenter.reset()
  }

  private fun setState(next: SessionState) {
    state = next
    sendEvent("onState", mapOf("state" to next.name.lowercase()))
  }

  private fun fail(code: String, message: String, t: Throwable) {
    sendEvent("onError", mapOf("code" to code, "message" to message))
    setState(SessionState.ERROR)
    android.util.Log.e("LinguaMindSpeech", "$code: $message", t)
  }

  private fun errorCodeFor(t: Throwable): String = when {
    t is SecurityException -> "E_MIC_PERMISSION"
    t.message?.contains("busy", true) == true -> "E_MIC_BUSY"
    t.message?.contains("microphone", true) == true -> "E_AUDIO"
    else -> "E_AUDIO"
  }

  private fun userMessageFor(code: String): String = when (code) {
    "E_MIC_PERMISSION" -> "Microphone access was denied. Enable it in Settings to keep listening."
    "E_MIC_BUSY" -> "Another app is using the microphone."
    else -> "The microphone could not be started."
  }
}
