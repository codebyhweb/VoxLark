package com.linguamind.sqlite

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LinguaMindSqlitePackage : Module() {
  override fun definition() = ModuleDefinition {
    Name("LinguaMindSqlitePackage")

    Modules(LinguaMindSqliteModule::class)
  }
}
