package com.motuskit.casekit

import kotlin.io.encoding.Base64
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import org.json.JSONTokener

/** A value from the server that is not what its reader wanted. Worded as the server words it. */
class DecodeError internal constructor(message: String) : Exception(message)

/** A JSON value and where it was found. The code that case generates reads props through it. */
class Node internal constructor(internal val value: Any?, private val path: String = "") {
  fun string(): String = value as? String ?: fail("string")

  fun bool(): Boolean = value as? Boolean ?: fail("boolean")

  fun number(): Double = (value as? Number)?.toDouble() ?: fail("number")

  fun int(): Int = whole(Int.MIN_VALUE.toDouble(), Int.MAX_VALUE.toDouble()).toInt()

  fun long(): Long = (value as? Long) ?: whole(-9007199254740991.0, 9007199254740991.0).toLong()

  private fun whole(min: Double, max: Double): Double =
    (value as? Number)?.toDouble()?.takeIf { it in min..max && it % 1 == 0.0 } ?: fail("int")

  fun char(): Char = string().singleOrNull() ?: fail("one character")

  fun <T> list(read: (Node) -> T): List<T> =
    (value as? List<*> ?: fail("array")).mapIndexed { i, v -> read(Node(v, "$path[$i]")) }

  fun <T> record(read: (Node) -> T): Map<String, T> =
    members().entries.associate { (k, v) -> "$k" to read(Node(v, at("$k"))) }

  fun field(name: String): Node =
    if (name in members()) Node(members()[name], at(name)) else throw DecodeError("${at(name)}: missing")

  /** None when absent or null. */
  fun optional(name: String): Node? = members()[name]?.let { Node(it, at(name)) }

  fun <T : Any> nullable(read: (Node) -> T): T? = value?.let { read(this) }

  fun <T> choice(all: List<T>, name: (T) -> String): T =
    string().let { text ->
      all.find { name(it) == text } ?: fail("one of ${all.joinToString(" ", transform = name)}")
    }

  internal fun bytes(): ByteArray = Base64.decode(string())

  private fun members(): Map<*, *> = value as? Map<*, *> ?: fail("object")

  private fun at(name: String) = if (path.isEmpty()) name else "$path.$name"

  private fun fail(expected: String): Nothing =
    throw DecodeError((if (path.isEmpty()) "" else "$path: ") + "expected $expected")
}

/** Something [write] knows how to write. */
internal interface Writable {
  val json: Any
}

internal fun fields(vararg all: Pair<String, Any?>): Map<String, Any?> =
  linkedMapOf(*all).filterValues { it != null }

/** Maps, lists, strings, numbers, booleans and null. None if it isn't JSON. */
internal fun parse(text: String): Any? =
  try {
    plain(JSONTokener(text).nextValue())
  } catch (_: JSONException) {
    null
  }

private fun plain(v: Any?): Any? =
  when (v) {
    is JSONObject -> v.keys().asSequence().associateWith { plain(v.get(it)) }
    is JSONArray -> List(v.length()) { plain(v.get(it)) }
    JSONObject.NULL -> null
    else -> v
  }

internal fun write(v: Any?): String =
  when (v) {
    null -> "null"
    is Writable -> write(v.json)
    is Boolean -> "$v"
    is Number -> if (v.toDouble().isFinite()) JSONObject.numberToString(v) else "null"
    is Map<*, *> ->
      v.entries.joinToString(",", "{", "}") { (k, x) -> JSONObject.quote("$k") + ":" + write(x) }
    is Iterable<*> -> v.joinToString(",", "[", "]") { write(it) }
    else -> JSONObject.quote("$v")
  }
