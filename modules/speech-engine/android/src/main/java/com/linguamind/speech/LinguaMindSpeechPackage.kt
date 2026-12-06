package com.linguamind.speech

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LinguaMindSpeechPackage : Module() {
  override fun definition() = ModuleDefinition {
    Name("LinguaMindSpeechPackage")

    Modules(LinguaMindSpeechModule::class)
  }
}
