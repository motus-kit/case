package com.motuskit.casekit.ksp

import com.google.devtools.ksp.processing.KSPLogger
import com.google.devtools.ksp.symbol.ClassKind
import com.google.devtools.ksp.symbol.KSClassDeclaration
import com.google.devtools.ksp.symbol.KSNode
import com.google.devtools.ksp.symbol.KSType
import com.google.devtools.ksp.symbol.KSTypeAlias
import com.google.devtools.ksp.symbol.Modifier

private val PLAIN =
  mapOf(
    "kotlin.String" to "string()",
    "kotlin.CharSequence" to "string()",
    "kotlin.Char" to "char()",
    "kotlin.Boolean" to "bool()",
    "kotlin.Int" to "int()",
    "kotlin.Long" to "long()",
    "kotlin.Short" to "int().toShort()",
    "kotlin.Byte" to "int().toByte()",
    "kotlin.UInt" to "long().toUInt()",
    "kotlin.ULong" to "long().toULong()",
    "kotlin.UShort" to "int().toUShort()",
    "kotlin.UByte" to "int().toUByte()",
    "kotlin.Double" to "number()",
    "kotlin.Float" to "number().toFloat()",
  )
private val LISTS =
  listOf("List", "Collection").map { "kotlin.collections.$it" } + "kotlin.collections.Iterable"

/** Functions that turn JSON into the data classes and enums that props are made of. */
class Readers(private val log: KSPLogger) {
  private val names = mutableMapOf<String, String>()
  val written = mutableListOf<String>()

  /** The name of the function that reads this class. None if it can't be read, and then it is logged. */
  fun of(c: KSClassDeclaration): String? {
    val type = c.qualifiedName?.asString() ?: return wrong("needs a name", c)
    names[type]?.let {
      return it
    }
    val name = "read${names.size}"
    names[type] = name
    val body = (if (c.classKind == ClassKind.ENUM_CLASS) choice(c, type) else fields(c, type)) ?: return null
    written += "private fun $name(n: Node): $type =\n  $body"
    return name
  }

  private fun choice(c: KSClassDeclaration, type: String): String {
    val entries =
      c.declarations
        .filterIsInstance<KSClassDeclaration>()
        .filter { it.classKind == ClassKind.ENUM_ENTRY }
        .map { it.simpleName.asString() }
    val cases = entries.map { "$type.$it -> ${literal(entry(it))}" }
    return "n.choice($type.values().toList()) {\n    when (it) {\n      ${cases.joinToString("\n      ")}\n    }\n  }"
  }

  private fun fields(c: KSClassDeclaration, type: String): String? {
    if (Modifier.DATA !in c.modifiers) return wrong("must be a data class", c)
    val all =
      c.primaryConstructor?.parameters.orEmpty().map { p ->
        val name = p.name?.asString() ?: return null
        val read = read(p.type.resolve(), "n.field(${literal(name)})", p) ?: return null
        "\n    `$name` = $read"
      }
    return "$type(${all.joinToString(",")})"
  }

  private fun read(given: KSType, n: String, at: KSNode): String? {
    val type = expand(given)
    val name = type.declaration.qualifiedName?.asString()
    if (type.isMarkedNullable || given.isMarkedNullable)
      return read(type.makeNotNullable(), "it", at)?.let { "$n.nullable { $it }" }
    PLAIN[name]?.let {
      return "$n.$it"
    }
    val inner = type.arguments.lastOrNull()?.type?.resolve()
    if (inner != null && name in LISTS) return read(inner, "it", at)?.let { "$n.list { $it }" }
    if (inner != null && name == "kotlin.collections.Set")
      return read(inner, "it", at)?.let { "$n.list { $it }.toSet()" }
    if (inner != null && name == "kotlin.collections.Map") {
      val key = type.arguments.first().type?.resolve()?.let { expand(it).declaration.qualifiedName?.asString() }
      if (key != "kotlin.String") return wrong("a map's keys must be strings", at)
      return read(inner, "it", at)?.let { "$n.record { $it }" }
    }
    val c = type.declaration as? KSClassDeclaration
    if (c == null || (c.classKind != ClassKind.ENUM_CLASS && Modifier.DATA !in c.modifiers))
      return wrong("case can't send a $type: use text, numbers, booleans, lists, maps, enums and data classes", at)
    return of(c)?.let { "$it($n)" }
  }

  private fun expand(type: KSType): KSType =
    when (val d = type.declaration) {
      is KSTypeAlias -> expand(d.type.resolve())
      else -> type
    }

  private fun wrong(why: String, at: KSNode): String? {
    log.error(why, at)
    return null
  }
}

/** As the server reads it (packages/server/src/scan/kotlin.ts): `PRIMARY` and `Primary` are `primary`. */
internal fun entry(name: String): String {
  val words = if (name.any { it in 'a'..'z' }) name else upper(name.lowercase())
  return words.replaceFirstChar { it.lowercaseChar() }
}

private fun upper(s: String) = Regex("_(.)").replace(s) { it.groupValues[1].uppercase() }
