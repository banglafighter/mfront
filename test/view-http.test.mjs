import assert from "node:assert/strict"
import { test } from "node:test"
import { registerAdapter } from "./http-fixtures.mjs"
import { createViewScope } from "../src/http/view-http-client.ts"

function setup() {
    const started = []
    const transport = {
        execute({ url, signal }) {
            started.push(url)
            return new Promise(resolve => {
                signal.addEventListener("abort", () => resolve({ statusCode: 0, headers: {} }), { once: true })
            })
        },
    }
    const adapter = registerAdapter({ http: { transport } })
    return { adapter, started, ...createViewScope(adapter.httpClient) }
}

test("view cleanup cancels its requests and download queue without affecting other clients", async () => {
    const { adapter, started, http, mount } = setup()
    const cleanup = mount()
    const events = []
    const background = new AbortController()
    const other = adapter.httpClient.request("/background", { signal: background.signal })
    const result = http.request("/details")
    const call = http.request("/list", {
        onCancel: () => events.push("list"),
        onSuccess: () => events.push("success"),
        onError: () => events.push("error"),
    })
    const batch = http.request(["/first", "/second"], {
        concurrency: 1,
        onComplete: () => events.push("complete"),
        onCancel: () => events.push("batch"),
    })
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(adapter.getLoadingCount(), 4)
    cleanup()
    assert.equal((await result).error.type, "cancelled")
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(call.isCancelled && batch.isCancelled, true)
    assert.deepEqual(events.sort(), ["batch", "list"])
    assert.equal(started.includes("/second"), false)
    assert.equal(adapter.getLoadingCount(), 1)
    background.abort()
    assert.equal((await other).error.type, "cancelled")
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(adapter.getLoadingCount(), 0)
})

test("effect remount and caller cancellation keep separate signals", async () => {
    const { http, mount, started } = setup()
    const cleanup = mount()
    cleanup()
    const unmount = mount()
    const external = new AbortController()
    const result = http.request("/one", { signal: external.signal })
    const next = http.request("/two", { onCancel() {} })
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(started, ["/one", "/two"])
    external.abort()
    assert.equal((await result).error.type, "cancelled")
    assert.equal(next.isCancelled, false)
    unmount()
    assert.equal(next.isCancelled, true)
})
