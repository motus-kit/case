package com.motuskit.casekit

import android.util.Log
import kotlin.math.min
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Renders what the server asks for, and says where it is on the screen. */
internal class CaseModel(private val registry: CaseRegistry, private val stage: Stage) {
  private var id = ""
  private var peer: Peer? = null

  /** Stays connected until cancelled. */
  suspend fun run() {
    current = this
    var wait = 100L
    try {
      while (true) {
        if (connect()) wait = 100
        delay(wait)
        wait = min(wait * 2, 2000)
      }
    } finally {
      if (current === this) current = null
      stage.clear()
    }
  }

  /** True when it got through. */
  private suspend fun connect(): Boolean = coroutineScope {
    val socket = WebSocket(registry.url.replaceFirst("http", "ws") + "/rpc")
    val peer = Peer(sendBytes = socket::send, send = socket::send)
    peer.on(CaseRPC.Render.METHOD) { render(CaseRPC.Render.read(it)) }
    if (stage.snapshots)
      peer.on(CaseRPC.Snapshot.METHOD) { stage.snapshot(CaseRPC.Snapshot.read(it)) }
    val messages = Channel<String>(Channel.UNLIMITED)
    val reader =
      launch(Dispatchers.IO) {
        try {
          socket.open()
          messages.send("")
          socket.read { messages.trySend(it) }
        } catch (_: java.io.IOException) {
          // No server, or no longer.
        } finally {
          messages.close()
        }
      }
    try {
      messages.receiveCatching().getOrNull() ?: return@coroutineScope false
      launch { hello(peer, socket) }
      for (text in messages) launch { peer.receive(text) }
      true
    } finally {
      this@CaseModel.peer = null
      peer.close()
      // Ends the reader.
      socket.close()
      reader.join()
    }
  }

  private suspend fun hello(peer: Peer, socket: WebSocket) {
    try {
      peer.call(
        CaseRPC.ClientHello(
          target = CaseRPC.Target.Android,
          role = CaseRPC.ClientHelloRole.Capture,
          device = serial(),
          rev = "",
          protocol = CaseRPC.PROTOCOL,
          files = registry.files,
          docs = registry.docs.associate { it.path to it.source },
        )
      )
      this.peer = peer
    } catch (e: RpcError) {
      Log.w("case", "${registry.url}: ${e.message}")
      socket.close()
    }
  }

  /** The server leaves it here: an app can't ask. */
  private suspend fun serial(): String? =
    withContext(Dispatchers.IO) {
      val get = Runtime.getRuntime().exec(arrayOf("getprop", "debug.case.serial"))
      get.inputStream.bufferedReader().readText().trim().ifEmpty { null }
    }

  fun report(name: String, args: List<Any?>) {
    peer?.notify(CaseRPC.ClientAction(CaseRPC.DocRef(id), name, args))
  }

  private suspend fun render(q: CaseRPC.Render): CaseRPC.RenderResult {
    id = q.ref.id
    val start = System.nanoTime()
    var placed: Placed? = null
    var error: CaseRPC.RenderError? = null
    try {
      if (!stage.inFront) throw Problem("the app is not in front")
      val doc =
        registry.docs.find { it.id == q.ref.id }
          ?: throw Problem("no doc ${q.ref.id} in this app; rebuild the app")
      placed = stage.show(q.width, doc.read(Node(q.props ?: emptyMap<String, Any?>())))
    } catch (e: CancellationException) {
      throw e
    } catch (e: Problem) {
      error = CaseRPC.RenderError("${e.message}")
    } catch (e: DecodeError) {
      error = CaseRPC.RenderError("props ${e.message}")
    } catch (e: Throwable) {
      error = CaseRPC.RenderError("$e", stack(e))
    }
    val scale = stage.density.toDouble()
    val p = placed ?: Placed(0f, 0f, 0, 0)
    val rect = CaseRPC.Rect(p.x / scale, p.y / scale, p.width / scale, p.height / scale)
    val settle = ((System.nanoTime() - start) / 1_000_000).toInt()
    val tree = if (error == null && placed != null) stage.tree(placed) else null
    return CaseRPC.RenderResult(rect, scale, rev = "", settle = settle, error = error, tree = tree)
  }

  private class Problem(message: String) : Exception(message)

  /** Frames of the project by their path: the runtime knows only file names. */
  private fun stack(e: Throwable): String {
    val paths = registry.files.keys + registry.docs.map { it.path }
    return e.stackTrace.joinToString("\n") { f ->
      val found = paths.filter { it.substringAfterLast('/') == f.fileName }
      "    at ${f.className}.${f.methodName} (${found.singleOrNull() ?: f.fileName}:${f.lineNumber})"
    }
  }

  companion object {
    var current: CaseModel? = null
  }
}
