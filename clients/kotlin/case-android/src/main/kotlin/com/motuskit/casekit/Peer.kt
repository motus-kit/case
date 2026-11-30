package com.motuskit.casekit

import java.nio.ByteBuffer
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeoutOrNull

internal interface Note : Writable {
  val method: String
}

internal interface Call<R> : Note {
  fun answer(n: Node): R
}

internal class RpcError(val code: Int, message: String) : Exception(message) {
  companion object {
    const val UNKNOWN_METHOD = -32601
    const val INVALID_PARAMS = -32602
    const val INTERNAL = -32603
    const val PARSE = -32700
    const val NO_CLIENT = -32001
    const val CAPTURE = -32009
    const val TIMEOUT = -32003
  }
}

/** One end of a JSON-RPC 2.0 socket. Used from one thread. */
internal class Peer(
  private val sendBytes: (ByteArray) -> Unit = {},
  private val send: (String) -> Unit,
) {
  private val handlers = mutableMapOf<String, suspend (Node) -> Any?>()
  private val pending = mutableMapOf<Int, CompletableDeferred<Node>>()
  private var next = 1
  private var closed = false

  /** The handler answers with something [write] can write, or with bytes. */
  fun on(method: String, handler: suspend (Node) -> Any?) {
    handlers[method] = handler
  }

  suspend fun <R> call(call: Call<R>, ms: Long = 10_000): R {
    if (closed) throw RpcError(RpcError.NO_CLIENT, "connection closed")
    val id = next++
    val reply = CompletableDeferred<Node>()
    pending[id] = reply
    try {
      message("id" to id, "method" to call.method, "params" to call)
      val n = withTimeoutOrNull(ms) { reply.await() }
      return call.answer(n ?: throw RpcError(RpcError.TIMEOUT, "${call.method} timed out"))
    } finally {
      pending.remove(id)
    }
  }

  fun notify(note: Note) = message("method" to note.method, "params" to note)

  suspend fun receive(text: String) {
    val msg = parse(text) as? Map<*, *> ?: return fail(null, RpcError(RpcError.PARSE, "not JSON"))
    val id = (msg["id"] as? Number)?.toInt()
    val method = msg["method"] as? String
    if (method == null) {
      val error = msg["error"] as? Map<*, *>
      val reply = pending[id] ?: return
      if (error == null) reply.complete(Node(msg["result"]))
      else reply.completeExceptionally(RpcError((error["code"] as? Number)?.toInt() ?: 0, "${error["message"]}"))
      return
    }
    try {
      val handler =
        handlers[method] ?: throw RpcError(RpcError.UNKNOWN_METHOD, "unknown method $method")
      val result =
        try {
          handler(Node(msg["params"] ?: emptyMap<String, Any?>()))
        } catch (e: DecodeError) {
          throw RpcError(RpcError.INVALID_PARAMS, "$method ${e.message}")
        }
      if (id == null) return
      if (result is ByteArray) {
        // The id, then the bytes, ahead of the reply that names them.
        sendBytes(ByteBuffer.allocate(4 + result.size).putInt(id).put(result).array())
        message("id" to id, "result" to mapOf("\$bin" to id))
      } else message("id" to id, "result" to result)
    } catch (e: CancellationException) {
      throw e
    } catch (e: RpcError) {
      if (id != null) fail(id, e)
    } catch (e: Exception) {
      if (id != null) fail(id, RpcError(RpcError.INTERNAL, "$e"))
    }
  }

  fun close() {
    closed = true
    for (reply in pending.values)
      reply.completeExceptionally(RpcError(RpcError.NO_CLIENT, "connection closed"))
  }

  private fun fail(id: Int?, e: RpcError) =
    message("id" to id, "error" to mapOf("code" to e.code, "message" to e.message))

  private fun message(vararg fields: Pair<String, Any?>) =
    send(write(linkedMapOf<String, Any?>("jsonrpc" to "2.0", *fields)))
}
