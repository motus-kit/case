package com.motuskit.casekit

import java.io.ByteArrayOutputStream
import java.io.Closeable
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URI
import java.util.concurrent.Executors
import kotlin.random.Random

/** A WebSocket client: it reads text only, and talks only to a server we wrote. */
internal class WebSocket(url: String) : Closeable {
  private val uri = URI(url)
  private val socket = Socket()
  private val writer = Executors.newSingleThreadExecutor()
  private lateinit var input: DataInputStream
  private lateinit var output: DataOutputStream

  /** Blocks. Throws when there is no server. */
  fun open() {
    val port = if (uri.port < 0) 80 else uri.port
    socket.connect(InetSocketAddress(uri.host, port), 2000)
    socket.tcpNoDelay = true
    input = DataInputStream(socket.getInputStream().buffered())
    output = DataOutputStream(socket.getOutputStream().buffered())
    val head =
      listOf(
        "GET ${uri.path} HTTP/1.1",
        "Host: ${uri.host}:$port",
        "Upgrade: websocket",
        "Connection: Upgrade",
        "Sec-WebSocket-Version: 13",
        "Sec-WebSocket-Key: Y2FzZWtpdC1hbmRyb2lkIQ==",
      )
    output.write(head.joinToString("\r\n", postfix = "\r\n\r\n").toByteArray())
    output.flush()
    val status = line()
    if (" 101 " !in status) throw IOException(status)
    while (line().isNotEmpty()) Unit
  }

  private fun line(): String {
    val out = StringBuilder()
    while (true) {
      val c = input.readUnsignedByte().toChar()
      if (c == '\n') return out.trimEnd('\r').toString()
      out.append(c)
    }
  }

  /** Blocks until the server is gone, with each message in turn. */
  fun read(receive: (String) -> Unit) {
    val message = ByteArrayOutputStream()
    while (true) {
      val first = input.readUnsignedByte()
      val data = ByteArray(length(input.readUnsignedByte()))
      input.readFully(data)
      when (first and 0x0f) {
        CLOSE -> return
        PING -> frame(PONG, data)
        CONTINUED,
        TEXT -> message.write(data)
      }
      if (first and 0x0f > TEXT || first and FINAL == 0) continue
      receive(message.toString("UTF-8"))
      message.reset()
    }
  }

  private fun length(n: Int): Int =
    when (n) {
      126 -> input.readUnsignedShort()
      127 -> Math.toIntExact(input.readLong())
      else -> n
    }

  fun send(text: String) = frame(TEXT, text.toByteArray())

  fun send(data: ByteArray) = frame(BINARY, data)

  /** Never on the caller's thread: Android forbids it on the main one. */
  private fun frame(kind: Int, data: ByteArray) {
    if (writer.isShutdown) return
    writer.execute {
      try {
        output.writeByte(FINAL or kind)
        when {
          data.size < 126 -> output.writeByte(MASKED or data.size)
          data.size < 65536 -> {
            output.writeByte(MASKED or 126)
            output.writeShort(data.size)
          }
          else -> {
            output.writeByte(MASKED or 127)
            output.writeLong(data.size.toLong())
          }
        }
        val mask = Random.nextBytes(4)
        output.write(mask)
        output.write(ByteArray(data.size) { (data[it].toInt() xor mask[it % 4].toInt()).toByte() })
        output.flush()
      } catch (_: IOException) {
        socket.close()
      }
    }
  }

  override fun close() {
    writer.shutdown()
    socket.close()
  }

  private companion object {
    const val CONTINUED = 0
    const val TEXT = 1
    const val BINARY = 2
    const val CLOSE = 8
    const val PING = 9
    const val PONG = 10
    const val FINAL = 0x80
    const val MASKED = 0x80
  }
}
