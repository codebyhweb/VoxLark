package com.linguamind.language

import android.app.ActivityManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.ThinkingConfig
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.Locale
import java.util.UUID
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout

class LanguageUnderstandingModule : Module() {
  private val engineLock = Any()
  private val inferenceMutex = Mutex()
  @Volatile private var engine: Engine? = null
  @Volatile private var activeConversation: Conversation? = null
  @Volatile private var textToSpeech: TextToSpeech? = null
  private val ttsLock = Any()

  override fun definition() = ModuleDefinition {
    Name("LinguaMindLanguageModel")

    AsyncFunction("isAvailable") {
      true
    }

    AsyncFunction("loadModel") { modelPath: String ->
      withContext(Dispatchers.IO) {
        val modelFile = File(modelPath)
        require(modelFile.isFile && modelFile.canRead()) { "The language model file is missing or unreadable." }
        val context = appContext.reactContext ?: error("The app is still starting.")
        val memory = readMemoryInfo(context)
        require(!memory.lowMemory && memory.availableRamBytes >= MIN_FREE_RAM_BYTES) {
          "There is not enough available memory to load the language model."
        }

        val startedAt = System.nanoTime()
        unloadCurrentEngine()
        val candidate = Engine(
          EngineConfig(
            modelPath = modelFile.absolutePath,
            backend = Backend.CPU(),
            maxNumTokens = MAX_CONTEXT_TOKENS,
            cacheDir = context.cacheDir.absolutePath,
          ),
        )
        try {
          candidate.initialize()
          synchronized(engineLock) { engine = candidate }
        } catch (error: Throwable) {
          runCatching { candidate.close() }
          throw error
        }
        val afterLoad = readMemoryInfo(context)
        mapOf(
          "loadedMs" to ((System.nanoTime() - startedAt) / 1_000_000L).toDouble(),
          "availableRamBytes" to afterLoad.availableRamBytes.toDouble(),
          "totalRamBytes" to afterLoad.totalRamBytes.toDouble(),
        )
      }
    }

    AsyncFunction("generate") { prompt: String, maxOutputTokens: Int ->
      require(prompt.isNotBlank()) { "There is no recognized text to interpret." }
      inferenceMutex.withLock {
        withContext(Dispatchers.IO) {
          val activeEngine = synchronized(engineLock) { engine }
            ?: error("Install and load a language model before interpretation.")
          val conversation = activeEngine.createConversation(
            ConversationConfig(
              maxOutputToken = maxOutputTokens.coerceIn(1, MAX_OUTPUT_TOKENS),
              thinkingConfig = ThinkingConfig(enableThinking = false, thinkingTokenBudget = 0),
            ),
          )
          activeConversation = conversation
          try {
            val output = StringBuilder()
            withTimeout(INFERENCE_TIMEOUT_MS) {
              conversation.sendMessageAsync(
                prompt,
                maxOutputToken = maxOutputTokens.coerceIn(1, MAX_OUTPUT_TOKENS),
                thinkingConfig = ThinkingConfig(enableThinking = false, thinkingTokenBudget = 0),
              ).collect { chunk -> output.append(chunk.toString()) }
            }
            output.toString()
          } catch (timeout: TimeoutCancellationException) {
            runCatching { conversation.cancelProcess() }
            throw IllegalStateException("Local interpretation timed out. The recognized speech was kept.", timeout)
          } finally {
            activeConversation = null
            runCatching { conversation.close() }
          }
        }
      }
    }

    AsyncFunction("cancelInference") {
      runCatching { activeConversation?.cancelProcess() }
      null
    }

    AsyncFunction("unloadModel") {
      inferenceMutex.withLock {
        withContext(Dispatchers.IO) { unloadCurrentEngine() }
      }
      null
    }

    AsyncFunction("memoryInfo") {
      val context = appContext.reactContext ?: error("The app is still starting.")
      val memory = readMemoryInfo(context)
      mapOf(
        "availableRamBytes" to memory.availableRamBytes.toDouble(),
        "totalRamBytes" to memory.totalRamBytes.toDouble(),
        "lowMemory" to memory.lowMemory,
      )
    }

    AsyncFunction("isVoiceAvailable") { language: String ->
      withContext(Dispatchers.Main) {
        val tts = getTextToSpeech(appContext.reactContext ?: error("The app is still starting."))
        findOfflineVoice(tts, language) != null
      }
    }

    AsyncFunction("speak") { text: String, language: String, rate: Double ->
      require(text.isNotBlank()) { "There is no reply text to speak." }
      withContext(Dispatchers.Main) {
        val tts = getTextToSpeech(appContext.reactContext ?: error("The app is still starting."))
        val locale = Locale.forLanguageTag(language)
        val voice = findOfflineVoice(tts, language)
          ?: throw IllegalStateException("No offline ${locale.displayName} voice is installed. Add offline voice data in Android text-to-speech settings.")
        tts.voice = voice
        tts.setSpeechRate(rate.toFloat().coerceIn(0.65f, 1.15f))
        val utteranceId = UUID.randomUUID().toString()
        val finished = CompletableDeferred<Unit>()
        tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
          override fun onStart(id: String?) = Unit
          override fun onDone(id: String?) {
            if (id == utteranceId) finished.complete(Unit)
          }
          @Deprecated("Deprecated in Java")
          override fun onError(id: String?) {
            if (id == utteranceId) finished.completeExceptionally(IllegalStateException("Text-to-speech failed."))
          }
          override fun onError(id: String?, errorCode: Int) {
            if (id == utteranceId) finished.completeExceptionally(IllegalStateException("Text-to-speech failed ($errorCode)."))
          }
        })
        val accepted = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId)
        if (accepted == TextToSpeech.ERROR) throw IllegalStateException("Android could not start text-to-speech.")
        withTimeoutOrNull(TTS_TIMEOUT_MS) { finished.await() }
          ?: throw IllegalStateException("Text-to-speech timed out.")
      }
    }

    AsyncFunction("stopSpeech") {
      withContext(Dispatchers.Main) { textToSpeech?.stop() }
      null
    }

    AsyncFunction("copyText") { text: String ->
      val context = appContext.reactContext ?: error("The app is still starting.")
      withContext(Dispatchers.Main) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        clipboard.setPrimaryClip(ClipData.newPlainText("LinguaMind reply", text))
      }
      null
    }

    OnDestroy {
      runCatching { activeConversation?.cancelProcess() }
      unloadCurrentEngine()
      textToSpeech?.shutdown()
      textToSpeech = null
    }
  }

  private fun unloadCurrentEngine() {
    val previous = synchronized(engineLock) {
      val loaded = engine
      engine = null
      loaded
    }
    previous?.close()
  }

  private fun readMemoryInfo(context: Context): MemorySnapshot {
    val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    val info = ActivityManager.MemoryInfo()
    manager.getMemoryInfo(info)
    return MemorySnapshot(info.availMem, info.totalMem, info.lowMemory)
  }

  private suspend fun getTextToSpeech(context: Context): TextToSpeech {
    synchronized(ttsLock) { textToSpeech }?.let { return it }
    val initialized = CompletableDeferred<TextToSpeech>()
    lateinit var candidate: TextToSpeech
    candidate = TextToSpeech(context.applicationContext) { status ->
      if (status == TextToSpeech.SUCCESS) {
        initialized.complete(candidate)
      } else {
        initialized.completeExceptionally(IllegalStateException("Android text-to-speech is unavailable."))
      }
    }
    val ready = withTimeout(TTS_INIT_TIMEOUT_MS) { initialized.await() }
    synchronized(ttsLock) {
      textToSpeech?.let {
        candidate.shutdown()
        return it
      }
      textToSpeech = ready
    }
    return ready
  }

  private fun findOfflineVoice(tts: TextToSpeech, language: String): Voice? {
    val target = Locale.forLanguageTag(language)
    return tts.voices
      ?.asSequence()
      ?.filter { it.locale.language == target.language && !it.isNetworkConnectionRequired }
      ?.maxByOrNull { it.quality }
  }

  private data class MemorySnapshot(
    val availableRamBytes: Long,
    val totalRamBytes: Long,
    val lowMemory: Boolean,
  )

  private companion object {
    const val MIN_FREE_RAM_BYTES = 1024L * 1024L * 1024L
    const val MAX_CONTEXT_TOKENS = 2048
    const val MAX_OUTPUT_TOKENS = 384
    const val INFERENCE_TIMEOUT_MS = 45_000L
    const val TTS_INIT_TIMEOUT_MS = 10_000L
    const val TTS_TIMEOUT_MS = 60_000L
  }
}