package com.linguamind.sqlite

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Minimal SQLite bridge.
 *
 * Deliberately small: the app only needs execute/query with positional
 * parameters. All SQL lives in TypeScript so this module contains no
 * business logic and is trivial to reason about for security review.
 *
 * Database files live in the app-private `databases/` directory, which is
 * inaccessible to other applications on non-rooted devices.
 */
class LinguaMindSqliteModule : Module() {
  private var database: SQLiteDatabase? = null

  override fun definition() = ModuleDefinition {
    Name("LinguaMindSqlite")

    AsyncFunction("open") { name: String, _version: Int, promise: Promise ->
      try {
        if (!isSafeDatabaseName(name)) {
          promise.reject("E_BAD_NAME", "Invalid database name", null)
          return@AsyncFunction
        }
        val context = appContext.reactContext
        if (context == null) {
          promise.reject("E_NO_CONTEXT", "React context unavailable", null)
          return@AsyncFunction
        }
        val path = context.getDatabasePath(name)
        val created = !path.exists()
        path.parentFile?.mkdirs()
        database?.close()
        database = SQLiteDatabase.openOrCreateDatabase(path, null)
        database?.enableWriteAheadLogging()
        database?.setForeignKeyConstraintsEnabled(true)
        promise.resolve(mapOf("path" to path.absolutePath, "created" to created))
      } catch (t: Throwable) {
        promise.reject("E_DB_OPEN", t.message ?: "Unable to open database", t)
      }
    }

    AsyncFunction("execute") { sql: String, params: List<Any?>, promise: Promise ->
      val db = database
      if (db == null) {
        promise.reject("E_DB_CLOSED", "Database is not open", null)
        return@AsyncFunction
      }
      try {
        val statement = db.compileStatement(sql)
        bind(statement, params)
        val normalizedSql = sql.trimStart().uppercase()
        val isInsert = normalizedSql.startsWith("INSERT ")
        val affected: Long
        val insertId: Long
        if (isInsert) {
          insertId = statement.executeInsert()
          affected = if (insertId >= 0L) 1L else 0L
        } else {
          affected = if (isQueryLike(sql)) 0L else statement.executeUpdateDelete().toLong()
          insertId = -1L
        }
        promise.resolve(mapOf("rowsAffected" to affected, "insertId" to insertId))
      } catch (t: Throwable) {
        promise.reject("E_DB_EXEC", t.message ?: "SQL execution failed", t)
      }
    }

    AsyncFunction("query") { sql: String, params: List<Any?>, promise: Promise ->
      val db = database
      if (db == null) {
        promise.reject("E_DB_CLOSED", "Database is not open", null)
        return@AsyncFunction
      }
      try {
        val args = params.map { if (it == null) null else it.toString() }.toTypedArray()
        val cursor = db.rawQuery(sql, args)
        val rows = ArrayList<Map<String, Any?>>(cursor.count)
        cursor.use { c ->
          val names = c.columnNames
          while (c.moveToNext()) {
            val row = HashMap<String, Any?>(names.size)
            for (i in names.indices) {
              row[names[i]] = when (c.getType(i)) {
                android.database.Cursor.FIELD_TYPE_NULL -> null
                android.database.Cursor.FIELD_TYPE_INTEGER -> c.getLong(i)
                android.database.Cursor.FIELD_TYPE_FLOAT -> c.getDouble(i)
                else -> c.getString(i)
              }
            }
            rows.add(row)
          }
        }
        promise.resolve(rows)
      } catch (t: Throwable) {
        promise.reject("E_DB_QUERY", t.message ?: "SQL query failed", t)
      }
    }

    AsyncFunction("close") { promise: Promise ->
      try {
        database?.close()
        database = null
        promise.resolve(null)
      } catch (t: Throwable) {
        promise.reject("E_DB_CLOSE", t.message ?: "Unable to close database", t)
      }
    }

    OnDestroy {
      database?.close()
      database = null
    }
  }

  private fun isSafeDatabaseName(name: String): Boolean {
    if (name.isEmpty() || name.length > 64) return false
    if (name.contains("..") || name.contains('/') || name.contains('\\')) return false
    return name.matches(Regex("^[A-Za-z0-9_.-]+\\.db$"))
  }

  private fun isQueryLike(sql: String): Boolean = !sql.trimStart().uppercase().startsWith("INSERT ")

  private fun bind(statement: android.database.sqlite.SQLiteStatement, params: List<Any?>) {
    params.forEachIndexed { index, value ->
      val position = index + 1
      when (value) {
        null -> statement.bindNull(position)
        is Boolean -> statement.bindLong(position, if (value) 1L else 0L)
        is Int -> statement.bindLong(position, value.toLong())
        is Long -> statement.bindLong(position, value)
        is Double -> statement.bindDouble(position, value)
        is Float -> statement.bindDouble(position, value.toDouble())
        else -> statement.bindString(position, value.toString())
      }
    }
  }
}
