package com.linguamind.files

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LinguaMindFilesPackage : Module() {
  override fun definition() = ModuleDefinition {
    Name("LinguaMindFilesPackage")

    Modules(LinguaMindFilesModule::class)
  }
}
