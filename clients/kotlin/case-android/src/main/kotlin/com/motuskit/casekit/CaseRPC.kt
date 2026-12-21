// Written by `pnpm gen` from packages/core/src/contract.ts. Do not edit.
package com.motuskit.casekit

internal object CaseRPC {
  const val PROTOCOL = 1

  enum class Appearance(override val json: String) : Writable {
    Light("light"),
    Dark("dark"),
    ;

    companion object {
      fun read(n: Node): Appearance = n.choice(entries) { it.json }
    }
  }

  data class ClientAction(
    val ref: DocRef,
    val name: String,
    val args: List<Any?>,
  ) : Note {
    override val method get() = METHOD
    override val json
      get() = fields("ref" to ref, "name" to name, "args" to args)

    companion object {
      const val METHOD = "client.action"

      fun read(n: Node) =
        ClientAction(
          ref = DocRef.read(n.field("ref")),
          name = n.field("name").string(),
          args = n.field("args").list { it.value },
        )
    }
  }

  data class ClientHello(
    val target: Target,
    val role: ClientHelloRole,
    val device: String? = null,
    val rev: String,
    val protocol: Int,
    val files: Map<String, String>? = null,
    val docs: Map<String, String>? = null,
  ) : Call<ClientHelloResult> {
    override val method get() = METHOD
    override val json
      get() = fields("target" to target, "role" to role, "device" to device, "rev" to rev, "protocol" to protocol, "files" to files, "docs" to docs)
    override fun answer(n: Node): ClientHelloResult = ClientHelloResult.read(n)

    companion object {
      const val METHOD = "client.hello"

      fun read(n: Node) =
        ClientHello(
          target = Target.read(n.field("target")),
          role = ClientHelloRole.read(n.field("role")),
          device = n.optional("device")?.let { it.string() },
          rev = n.field("rev").string(),
          protocol = n.field("protocol").int(),
          files = n.optional("files")?.let { it.record { it.string() } },
          docs = n.optional("docs")?.let { it.record { it.string() } },
        )
    }
  }

  data class ClientHelloResult(
    val id: String,
    val rev: String,
    val overrides: Map<String, Map<String, Any?>>,
  ) : Writable {
    override val json
      get() = fields("id" to id, "rev" to rev, "overrides" to overrides)

    companion object {
      fun read(n: Node) =
        ClientHelloResult(
          id = n.field("id").string(),
          rev = n.field("rev").string(),
          overrides = n.field("overrides").record { it.record { it.value } },
        )
    }
  }

  enum class ClientHelloRole(override val json: String) : Writable {
    Capture("capture"),
    Viewer("viewer"),
    ;

    companion object {
      fun read(n: Node): ClientHelloRole = n.choice(entries) { it.json }
    }
  }

  data class ClientLog(
    val level: LogLevel,
    val msg: String,
  ) : Note {
    override val method get() = METHOD
    override val json
      get() = fields("level" to level, "msg" to msg)

    companion object {
      const val METHOD = "client.log"

      fun read(n: Node) =
        ClientLog(
          level = LogLevel.read(n.field("level")),
          msg = n.field("msg").string(),
        )
    }
  }

  data class ClientReloaded(
    val rev: String,
    val files: Map<String, String>? = null,
  ) : Note {
    override val method get() = METHOD
    override val json
      get() = fields("rev" to rev, "files" to files)

    companion object {
      const val METHOD = "client.reloaded"

      fun read(n: Node) =
        ClientReloaded(
          rev = n.field("rev").string(),
          files = n.optional("files")?.let { it.record { it.string() } },
        )
    }
  }

  data class Diff(
    val ratio: Double,
    val pixels: Int? = null,
    val path: String? = null,
    val side: String? = null,
    val crop: String? = null,
    val box: Rect? = null,
    val boxes: List<Rect>? = null,
    val was: List<Int>? = null,
    val now: List<Int>? = null,
    val since: String? = null,
  ) : Writable {
    override val json
      get() = fields("ratio" to ratio, "pixels" to pixels, "path" to path, "side" to side, "crop" to crop, "box" to box, "boxes" to boxes, "was" to was, "now" to now, "since" to since)

    companion object {
      fun read(n: Node) =
        Diff(
          ratio = n.field("ratio").number(),
          pixels = n.optional("pixels")?.let { it.int() },
          path = n.optional("path")?.let { it.string() },
          side = n.optional("side")?.let { it.string() },
          crop = n.optional("crop")?.let { it.string() },
          box = n.optional("box")?.let { Rect.read(it) },
          boxes = n.optional("boxes")?.let { it.list { Rect.read(it) } },
          was = n.optional("was")?.let { it.list { it.int() } },
          now = n.optional("now")?.let { it.list { it.int() } },
          since = n.optional("since")?.let { it.string() },
        )
    }
  }

  data class DocRef(
    val id: String,
    val variant: String? = null,
  ) : Writable {
    override val json
      get() = fields("id" to id, "variant" to variant)

    companion object {
      fun read(n: Node) =
        DocRef(
          id = n.field("id").string(),
          variant = n.optional("variant")?.let { it.string() },
        )
    }
  }

  data class DocsChanged(
    val ids: List<String>,
  ) : Note {
    override val method get() = METHOD
    override val json
      get() = fields("ids" to ids)

    companion object {
      const val METHOD = "docs.changed"

      fun read(n: Node) =
        DocsChanged(
          ids = n.field("ids").list { it.string() },
        )
    }
  }

  data class ErrorInfo(
    val code: Int,
    val message: String,
    val at: String? = null,
    val stack: String? = null,
    val componentStack: String? = null,
  ) : Writable {
    override val json
      get() = fields("code" to code, "message" to message, "at" to at, "stack" to stack, "componentStack" to componentStack)

    companion object {
      fun read(n: Node) =
        ErrorInfo(
          code = n.field("code").int(),
          message = n.field("message").string(),
          at = n.optional("at")?.let { it.string() },
          stack = n.optional("stack")?.let { it.string() },
          componentStack = n.optional("componentStack")?.let { it.string() },
        )
    }
  }

  enum class LogLevel(override val json: String) : Writable {
    Error("error"),
    Warn("warn"),
    Info("info"),
    Debug("debug"),
    ;

    companion object {
      fun read(n: Node): LogLevel = n.choice(entries) { it.json }
    }
  }

  data class PagesChanged(
    val paths: List<String>,
  ) : Note {
    override val method get() = METHOD
    override val json
      get() = fields("paths" to paths)

    companion object {
      const val METHOD = "pages.changed"

      fun read(n: Node) =
        PagesChanged(
          paths = n.field("paths").list { it.string() },
        )
    }
  }

  data class PropsChanged(
    val ref: DocRef,
    val props: Map<String, Any?>,
  ) : Note {
    override val method get() = METHOD
    override val json
      get() = fields("ref" to ref, "props" to props)

    companion object {
      const val METHOD = "props.changed"

      fun read(n: Node) =
        PropsChanged(
          ref = DocRef.read(n.field("ref")),
          props = n.field("props").record { it.value },
        )
    }
  }

  data class Rect(
    val x: Double,
    val y: Double,
    val width: Double,
    val height: Double,
  ) : Writable {
    override val json
      get() = fields("x" to x, "y" to y, "width" to width, "height" to height)

    companion object {
      fun read(n: Node) =
        Rect(
          x = n.field("x").number(),
          y = n.field("y").number(),
          width = n.field("width").number(),
          height = n.field("height").number(),
        )
    }
  }

  data class Reload(
    val rev: String,
  ) : Note {
    override val method get() = METHOD
    override val json
      get() = fields("rev" to rev)

    companion object {
      const val METHOD = "reload"

      fun read(n: Node) =
        Reload(
          rev = n.field("rev").string(),
        )
    }
  }

  data class Render(
    val ref: DocRef,
    val props: Map<String, Any?>? = null,
    val width: Double? = null,
    val appearance: Appearance? = null,
    val screen: Boolean? = null,
  ) : Call<RenderResult> {
    override val method get() = METHOD
    override val json
      get() = fields("ref" to ref, "props" to props, "width" to width, "appearance" to appearance, "screen" to screen)
    override fun answer(n: Node): RenderResult = RenderResult.read(n)

    companion object {
      const val METHOD = "render"

      fun read(n: Node) =
        Render(
          ref = DocRef.read(n.field("ref")),
          props = n.optional("props")?.let { it.record { it.value } },
          width = n.optional("width")?.let { it.number() },
          appearance = n.optional("appearance")?.let { Appearance.read(it) },
          screen = n.optional("screen")?.let { it.bool() },
        )
    }
  }

  data class RenderError(
    val message: String,
    val stack: String? = null,
    val componentStack: String? = null,
  ) : Writable {
    override val json
      get() = fields("message" to message, "stack" to stack, "componentStack" to componentStack)

    companion object {
      fun read(n: Node) =
        RenderError(
          message = n.field("message").string(),
          stack = n.optional("stack")?.let { it.string() },
          componentStack = n.optional("componentStack")?.let { it.string() },
        )
    }
  }

  data class RenderResult(
    val rect: Rect,
    val scale: Double,
    val rev: String,
    val settle: Int,
    val error: RenderError? = null,
    val tree: String? = null,
  ) : Writable {
    override val json
      get() = fields("rect" to rect, "scale" to scale, "rev" to rev, "settle" to settle, "error" to error, "tree" to tree)

    companion object {
      fun read(n: Node) =
        RenderResult(
          rect = Rect.read(n.field("rect")),
          scale = n.field("scale").number(),
          rev = n.field("rev").string(),
          settle = n.field("settle").int(),
          error = n.optional("error")?.let { RenderError.read(it) },
          tree = n.optional("tree")?.let { it.string() },
        )
    }
  }

  data class Shot(
    val ref: String,
    val target: Target,
    val status: ShotStatus,
    val client: String? = null,
    val device: String? = null,
    val session: String? = null,
    val appearance: Appearance? = null,
    val env: String? = null,
    val path: String? = null,
    val size: List<Int>? = null,
    val sha: String? = null,
    val rev: String? = null,
    val overrides: Boolean? = null,
    val time: String? = null,
    val ms: Int? = null,
    val timing: Timing? = null,
    val reason: String? = null,
    val error: ErrorInfo? = null,
    val baseline: String? = null,
    val diff: Diff? = null,
    val tree: ShotTree? = null,
  ) : Writable {
    override val json
      get() = fields("ref" to ref, "target" to target, "status" to status, "client" to client, "device" to device, "session" to session, "appearance" to appearance, "env" to env, "path" to path, "size" to size, "sha" to sha, "rev" to rev, "overrides" to overrides, "time" to time, "ms" to ms, "timing" to timing, "reason" to reason, "error" to error, "baseline" to baseline, "diff" to diff, "tree" to tree)

    companion object {
      fun read(n: Node) =
        Shot(
          ref = n.field("ref").string(),
          target = Target.read(n.field("target")),
          status = ShotStatus.read(n.field("status")),
          client = n.optional("client")?.let { it.string() },
          device = n.optional("device")?.let { it.string() },
          session = n.optional("session")?.let { it.string() },
          appearance = n.optional("appearance")?.let { Appearance.read(it) },
          env = n.optional("env")?.let { it.string() },
          path = n.optional("path")?.let { it.string() },
          size = n.optional("size")?.let { it.list { it.int() } },
          sha = n.optional("sha")?.let { it.string() },
          rev = n.optional("rev")?.let { it.string() },
          overrides = n.optional("overrides")?.let { it.bool() },
          time = n.optional("time")?.let { it.string() },
          ms = n.optional("ms")?.let { it.int() },
          timing = n.optional("timing")?.let { Timing.read(it) },
          reason = n.optional("reason")?.let { it.string() },
          error = n.optional("error")?.let { ErrorInfo.read(it) },
          baseline = n.optional("baseline")?.let { it.string() },
          diff = n.optional("diff")?.let { Diff.read(it) },
          tree = n.optional("tree")?.let { ShotTree.read(it) },
        )
    }
  }

  data class ShotDone(
    val shot: Shot,
    val req: String,
  ) : Note {
    override val method get() = METHOD
    override val json
      get() = fields("shot" to shot, "req" to req)

    companion object {
      const val METHOD = "shot.done"

      fun read(n: Node) =
        ShotDone(
          shot = Shot.read(n.field("shot")),
          req = n.field("req").string(),
        )
    }
  }

  enum class ShotStatus(override val json: String) : Writable {
    Shot("shot"),
    Same("same"),
    Cached("cached"),
    Skip("skip"),
    Error("error"),
    ;

    companion object {
      fun read(n: Node): ShotStatus = n.choice(entries) { it.json }
    }
  }

  data class ShotTree(
    val path: String,
    val changes: List<String>? = null,
  ) : Writable {
    override val json
      get() = fields("path" to path, "changes" to changes)

    companion object {
      fun read(n: Node) =
        ShotTree(
          path = n.field("path").string(),
          changes = n.optional("changes")?.let { it.list { it.string() } },
        )
    }
  }

  data class Show(
    val ref: DocRef,
  ) : Note {
    override val method get() = METHOD
    override val json
      get() = fields("ref" to ref)

    companion object {
      const val METHOD = "show"

      fun read(n: Node) =
        Show(
          ref = DocRef.read(n.field("ref")),
        )
    }
  }

  data class Snapshot(
    val rect: Rect,
    val maxEdge: Int,
  ) : Call<ByteArray> {
    override val method get() = METHOD
    override val json
      get() = fields("rect" to rect, "maxEdge" to maxEdge)
    override fun answer(n: Node): ByteArray = n.bytes()

    companion object {
      const val METHOD = "snapshot"

      fun read(n: Node) =
        Snapshot(
          rect = Rect.read(n.field("rect")),
          maxEdge = n.field("maxEdge").int(),
        )
    }
  }

  enum class Target(override val json: String) : Writable {
    Web("web"),
    ReactNative("react-native"),
    Ios("ios"),
    Android("android"),
    ;

    companion object {
      fun read(n: Node): Target = n.choice(entries) { it.json }
    }
  }

  data class Timing(
    val wait: Int,
    val render: Int,
    val settle: Int,
    val capture: Int,
    val encode: Int,
  ) : Writable {
    override val json
      get() = fields("wait" to wait, "render" to render, "settle" to settle, "capture" to capture, "encode" to encode)

    companion object {
      fun read(n: Node) =
        Timing(
          wait = n.field("wait").int(),
          render = n.field("render").int(),
          settle = n.field("settle").int(),
          capture = n.field("capture").int(),
          encode = n.field("encode").int(),
        )
    }
  }
}
