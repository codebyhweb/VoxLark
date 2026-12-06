package com.voxlark.sqlite

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class VoxLarkSqlitePackage : Module() {
  override fun definition() = ModuleDefinition {
    Name("VoxLarkSqlitePackage")

    Modules(VoxLarkSqliteModule::class)
  }
}
