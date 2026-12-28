import assert from "node:assert/strict"
import { test } from "node:test"
import { registerAdapter } from "./http-fixtures.mjs"
import { DefaultAdapter, MFront, useAppContext } from "mfront"
import { attachContext } from "../src/application/app-context.ts"

test("context owns its config and supports partial updates and selected subscriptions", () => {
    const config = { defaultTitle: "School" }
    const { context } = registerAdapter({ config })
    const detach = attachContext(context)
    try {
        config.defaultTitle = "External"
        assert.equal(useAppContext.get().config.defaultTitle, "School")
        const titles = []
        const changes = []
        const off = useAppContext.subscribe(state => state.config.defaultTitle, (next, old) => titles.push([next, old]))
        const all = useAppContext.subscribe(state => changes.push(state.loadingCount))
        useAppContext.set({ loadingCount: 2 })
        useAppContext.get().stopLoading()
        useAppContext.set(state => ({ config: { ...state.config, defaultTitle: "Portal" } }))
        off()
        all()
        context.get().setConfig({ defaultTitle: "After unsubscribe" })
        assert.deepEqual(titles, [["Portal", "School"]])
        assert.deepEqual(changes, [2, 1, 1])
    } finally {
        detach()
    }
})

test("services resolve one active app and cannot accidentally read another app", () => {
    const first = registerAdapter({ config: { defaultTitle: "One" } })
    const detach = attachContext(first.context)
    try {
        assert.equal(useAppContext.get().config.defaultTitle, "One")
        const other = attachContext(registerAdapter().context)
        try {
            assert.throws(() => useAppContext.get(), /one active application/)
        } finally {
            other()
        }
        assert.equal(useAppContext.get(), first.context.get())
    } finally {
        detach()
    }
    assert.throws(() => useAppContext.get(), /one active application/)
})

test("boot exposes config and UI actions to the HTTP adapter and cleans up a failed boot", () => {
    class Adapter extends DefaultAdapter {
        setUIAdapter() { return { action: { title: () => useAppContext.get().config.defaultTitle } } }
        setHTTPClient() {
            assert.equal(useAppContext.get().uiAction.title(), "School")
            throw new Error("Stop before mounting")
        }
    }
    globalThis.document = { title: "" }
    try {
        const registry = { config: { defaultTitle: "School" }, adapter: new Adapter() }
        assert.throws(() => MFront.boot({ viewHolder: {}, registry }), /Stop before mounting/)
        assert.throws(() => useAppContext.get(), /one active application/)
    } finally {
        delete globalThis.document
    }
})

test("context patches, subscriptions and HTTP defaults stay local to a registration", async () => {
    const first = registerAdapter({
        config: { currency: "BDT", apiBaseUrl: "/old" },
        staticConfig: { menus: ["Home"] },
        http: { transport: { execute: async r => ({ statusCode: 200, headers: {}, body: r.baseURL }) } },
    })
    const other = registerAdapter()
    const { context } = first
    const events = []
    const off = context.subscribe((current, previous) => events.push([current.config.apiBaseUrl, previous.config.apiBaseUrl]))
    context.get().setConfig({ apiBaseUrl: "/new" })
    off()
    context.get().setStaticConfig({ flag: true })
    assert.deepEqual(context.get().staticConfig, { menus: ["Home"], flag: true })
    assert.equal(context.get().config.currency, "BDT")
    assert.deepEqual(events, [["/new", "/old"]])
    assert.equal((await first.httpClient.request("/")).data, "/new")
    assert.equal(other.context.get().config.apiBaseUrl, undefined)
})

test("manual work cannot stop the HTTP loading indicator", async () => {
    const pending = Promise.withResolvers()
    const adapter = registerAdapter({ http: { transport: { execute: () => pending.promise } } })
    const { startLoading, stopLoading } = adapter.context.get()
    const counts = []
    adapter.subscribeLoading(() => counts.push(adapter.getLoadingCount()))
    startLoading()
    startLoading()
    const result = adapter.httpClient.request("/pending")
    stopLoading()
    stopLoading()
    stopLoading()
    assert.equal(adapter.context.get().loadingCount, 1)
    adapter.context.set({ loadingCount: 0 })
    assert.equal(adapter.context.get().loadingCount, 1)
    pending.resolve({ statusCode: 200, body: true, headers: {} })
    await result
    assert.deepEqual(counts, [1, 2, 3, 2, 1, 0])
})
