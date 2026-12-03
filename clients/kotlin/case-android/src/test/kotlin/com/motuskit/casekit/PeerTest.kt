package com.motuskit.casekit

import java.io.File
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class PeerTest {
  private val repo = File(System.getProperty("case.repo")!!)

  /** The same messages, with the same answers, as every other peer. */
  @Test
  fun fixtures() = runBlocking {
    val golden = File(repo, "packages/core/src/golden/fixtures.golden").readLines().filter { it.isNotEmpty() }
    assertTrue(golden.size > 5)
    for (line in golden) {
      val (name, want) = line.split(" → ")
      val fixture = parse(File(repo, "fixtures/rpc/$name").readText()) as Map<*, *>
      val sent = mutableListOf<String>()
      val peer = Peer(send = sent::add)
      fun answer(method: String, check: (Node) -> Unit) =
        peer.on(method) {
          check(it)
          mapOf("ok" to true)
        }
      answer("server.status") {}
      answer("shot.capture") { it.field("refs").list(Node::string) }
      answer("props.set") { CaseRPC.DocRef.read(it.field("ref")) }
      answer(CaseRPC.ClientHello.METHOD) { CaseRPC.ClientHello.read(it) }
      answer(CaseRPC.Render.METHOD) { CaseRPC.Render.read(it) }
      answer(CaseRPC.Snapshot.METHOD) { CaseRPC.Snapshot.read(it) }
      peer.receive(write(fixture["message"]))
      assertEquals(name, if (want == "-") emptyList() else listOf(parse(want)), sent.map(::parse))
    }
  }

  @Test
  fun call() = runBlocking {
    lateinit var other: Peer
    lateinit var peer: Peer
    peer = Peer { launch { other.receive(it) } }
    other = Peer { launch { peer.receive(it) } }
    other.on(CaseRPC.Render.METHOD) {
      if (CaseRPC.Render.read(it).ref.id == "bad") throw RpcError(-32005, "no")
      CaseRPC.RenderResult(CaseRPC.Rect(1.0, 2.0, 3.5, 4.0), 3.0, "", 5)
    }
    val r = peer.call(CaseRPC.Render(CaseRPC.DocRef("Button")))
    assertEquals(3.5, r.rect.width, 0.0)
    assertEquals(5, r.settle)
    assertEquals(-32005, code { peer.call(CaseRPC.Render(CaseRPC.DocRef("bad"))) })
    val none = Peer {}
    assertEquals(RpcError.TIMEOUT, code { none.call(CaseRPC.Render(CaseRPC.DocRef("x")), 10) })
    none.close()
    assertEquals(RpcError.NO_CLIENT, code { none.call(CaseRPC.Render(CaseRPC.DocRef("x"))) })
  }

  @Test
  fun bytes() = runBlocking {
    val sent = mutableListOf<Any>()
    val peer = Peer(sendBytes = { sent.add(it.toList()) }, send = { sent.add(it) })
    peer.on(CaseRPC.Snapshot.METHOD) { byteArrayOf(9, 8) }
    peer.receive(
      """{"v":1,"id":258,"method":"snapshot","params":{"rect":{"x":0,"y":0,"width":1,"height":1},"maxEdge":9}}"""
    )
    assertEquals(listOf<Byte>(0, 0, 1, 2, 9, 8), sent[0])
    assertTrue("\"\$bin\":258" in sent[1] as String)
  }

  private suspend fun code(f: suspend () -> Unit): Int? =
    try {
      f()
      null
    } catch (e: RpcError) {
      e.code
    }

  @Test
  fun notJson() = runBlocking {
    for (text in listOf("{", "", "x")) {
      val sent = mutableListOf<String>()
      Peer(send = sent::add).receive(text)
      assertTrue(text, "-32700" in sent.single())
    }
  }

  @Test
  fun problems() {
    val n = Node(parse("""{"a":{"b":[1,"x"]},"n":null,"d":1.5,"s":"on","i":3.0}"""))
    fun problem(f: () -> Unit) = assertThrows(DecodeError::class.java) { f() }.message
    assertEquals("a.b[1]: expected number", problem { n.field("a").field("b").list(Node::number) })
    assertEquals("a.c: missing", problem { n.field("a").field("c") })
    assertEquals("d: expected int", problem { n.field("d").int() })
    assertEquals("s: expected one of off", problem { n.field("s").choice(listOf("off")) { it } })
    assertEquals("expected string", problem { n.string() })
    assertEquals(3, n.field("i").int())
    assertEquals(null, n.optional("n"))
    assertEquals(null, n.field("n").nullable(Node::string))
  }

  @Test
  fun writes() {
    val text = write(mapOf("a" to listOf(1, 2.5, null, true, "\"\n"), "r" to CaseRPC.DocRef("x")))
    assertEquals("""{"a":[1,2.5,null,true,"\"\n"],"r":{"id":"x"}}""", text)
  }
}
