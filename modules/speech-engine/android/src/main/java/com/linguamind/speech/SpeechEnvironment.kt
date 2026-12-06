package com.linguamind.speech

import android.os.Build
import android.os.Debug
import java.io.File

/** Device/ABI helpers used by the module and by the memory guard. */
object SpeechEnvironment {
  val abiName: String = Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown"

  val supportedAbi: Boolean
    get() = Build.SUPPORTED_ABIS.any { it in setOf("arm64-v8a", "armeabi-v7a", "x86_64", "x86") }
}

object MemoryInfo {
  fun freeRamBytes(): Long = try {
    var availableKb = 0L
    File("/proc/meminfo").forEachLine { line ->
      if (availableKb == 0L && (line.startsWith("MemAvailable:") || line.startsWith("MemFree:"))) {
        availableKb = line.split(Regex("\\s+")).getOrNull(1)?.toLongOrNull() ?: 0L
      }
    }
    availableKb * 1024
  } catch (_: Throwable) {
    0L
  }

  fun heapHeadroomBytes(): Long {
    val rt = Runtime.getRuntime()
    return rt.maxMemory() - (rt.totalMemory() - rt.freeMemory())
  }

  fun totalPssKb(): Long = try {
    val info = Debug.MemoryInfo()
    Debug.getMemoryInfo(info)
    info.totalPss.toLong()
  } catch (_: Throwable) {
    0L
  }
}
