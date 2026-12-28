import assert from "node:assert/strict"
import { test } from "node:test"
import { browserStorage } from "mfront"

function memory() {
    const values = new Map()
    return {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
        removeItem: key => values.delete(key),
        clear: () => values.clear(),
    }
}

test("storage preserves JSON, string types, UTF-8 Base64 and separate sessions", t => {
    globalThis.window = { localStorage: memory(), sessionStorage: memory() }
    t.after(() => { delete globalThis.window })
    const local = browserStorage()
    window.localStorage.setItem("legacy", btoa("café"))
    assert.equal(local.get("legacy", { decodeBase64: true }), "café")
    window.localStorage.setItem("legacy", btoa(JSON.stringify({ text: "mañana" })))
    assert.deepEqual(local.get("legacy", { decodeBase64: true }), { text: "mañana" })
    const session = browserStorage("session")
    for (const value of ["", "false", "null", "123", false, 0, { label: "বাংলা" }]) {
        assert.equal(local.set("key", value), true)
        assert.deepEqual(local.get("key"), value)
    }
    local.set("language", "bn")
    assert.equal(window.localStorage.getItem("language"), "bn")
    session.set("key", "বাংলা", { encodeBase64: true })
    assert.equal(session.get("key", { decodeBase64: true }), "বাংলা")
    local.clear()
    assert.equal(local.get("key"), null)
    assert.equal(session.get("key", { decodeBase64: true }), "বাংলা")
    session.remove("key")
    assert.equal(session.get("key"), null)
    local.set("bad", "%%%")
    assert.equal(local.get("bad", { decodeBase64: true }), null)
    assert.equal(local.set("bad", 1n), false)
})

test("unavailable or denied browser storage fails gracefully", t => {
    const storage = browserStorage()
    assert.equal(storage.get("key"), null)
    assert.equal(storage.set("key", "test"), false)
    globalThis.window = { get localStorage() { throw new Error("Denied") } }
    t.after(() => { delete globalThis.window })
    assert.equal(storage.get("key"), null)
    assert.equal(storage.clear(), false)
})
