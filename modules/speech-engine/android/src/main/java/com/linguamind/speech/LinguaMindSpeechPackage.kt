package com.voxlark.speech

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class VoxLarkSpeechPackage : Module() {
  override fun definition() = ModuleDefinition {
    Name("VoxLarkSpeechPackage")

    Modules(VoxLarkSpeechModule::class)
  }
}
