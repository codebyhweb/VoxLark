package com.voxlark.files

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class VoxLarkFilesPackage : Module() {
  override fun definition() = ModuleDefinition {
    Name("VoxLarkFilesPackage")

    Modules(VoxLarkFilesModule::class)
  }
}
