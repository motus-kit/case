package com.motuskit.casekit

import java.io.DataInputStream
import java.net.InetAddress
import java.net.ServerSocket
import kotlin.concurrent.thread
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class WebSocketTest {
  /** One client, after its handshake. */
  private fun serve(status: String, talk: (DataInputStream, java.io.OutputStream) -> Unit): String {
    val server = ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))
    thread {
      server.accept().use { s ->
        val input = DataInputStream(s.getInputStream())
        while (input.readLine().isNotEmpty()) Unit
        s.getOutputStream().write("HTTP/1.1 $status\r\nUpgrade: websocket\r\n\r\n".toByteArray())
        talk(input, s.getOutputStream())
      }
    }
    return "ws://127.0.0.1:${server.localPort}/rpc"
  }

  private fun DataInputStream.masked(): String {
    readUnsignedByte()
    val short = readUnsignedByte() and 0x7f
    val size = if (short == 126) readUnsignedShort() else short
    val mask = ByteArray(4).also(::readFully)
    val data = ByteArray(size).also(::readFully)
    return String(ByteArray(size) { (data[it].toInt() xor mask[it % 4].toInt()).toByte() })
  }

  @Test
  fun messages() {
    val long = "é".repeat(200)
    val got = mutableListOf<String>()
    val url =
      serve("101 Switching Protocols") { input, out ->
        // A ping, then one message in two frames.
        out.write(byteArrayOf(0x89.toByte(), 1, 'p'.code.toByte()))
        out.write(byteArrayOf(0x01, 1, 'a'.code.toByte(), 0x80.toByte(), 1, 'b'.code.toByte()))
        val bytes = long.toByteArray()
        out.write(byteArrayOf(0x81.toByte(), 126, (bytes.size shr 8).toByte(), bytes.size.toByte()))
        out.write(bytes)
        assertEquals("p", input.masked())
        assertEquals(long, input.masked())
        out.write(byteArrayOf(0x88.toByte(), 0))
      }
    WebSocket(url).use { s ->
      s.open()
      s.read {
        got += it
        if (it == long) s.send(it)
      }
    }
    assertEquals(listOf("ab", long), got)
  }

  @Test
  fun notAWebSocket() {
    val url = serve("404 Not Found") { _, _ -> }
    assertThrows(java.io.IOException::class.java) { WebSocket(url).open() }
  }
}
