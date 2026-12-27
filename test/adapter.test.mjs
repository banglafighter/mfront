import { registerAdapter } from "./http-fixtures.mjs"
import assert from "node:assert/strict"
import { test } from "node:test"
import { renderToStaticMarkup } from "react-dom/server"
import {
    createElement, createHTTPClient, DefaultAdapter, MFrontAdapterProvider, MFrontException,
    useHTTPClient, useLoadingCount, useMFrontAdapter,
} from "mfront"

function render(adapter, children) {
    return renderToStaticMarkup(createElement(MFrontAdapterProvider, { adapter }, children))
}

function Loading() {
    const count = useLoadingCount()
    return count > 0 ? createElement("span", null, count) : null
}

test("registration reuses one client in services, components and central UI", async () => {
    let created = 0
    const clients = []
    function Probe() {
        clients.push(useHTTPClient())
        return useMFrontAdapter().uiAdapterData.label
    }
    class CustomAdapter extends DefaultAdapter {
        setHTTPClient(options) {
            created++
            return super.setHTTPClient(options)
        }
        setUIAdapter() { return { label: "registered" } }
        setCentralUI() { return createElement(Probe) }
    }
    const registration = registerAdapter({
        config: { apiBaseUrl: "/api" },
        adapter: new CustomAdapter(),
        http: { transport: { execute: async request => ({ statusCode: 200, headers: {}, body: request.baseURL }) } },
    })
    for (let i = 0; i < 2; i++) {
        assert.equal(render(registration, createElement(Probe)), "registeredregistered")
    }
    assert.equal(created, 1)
    assert.equal(clients.length, 4)
    assert.ok(clients.every(client => client === registration.httpClient))
    assert.equal((await registration.httpClient.request("/students")).data, "/api")
})

test("nested applications resolve the nearest client and allow a replacement", () => {
    const custom = createHTTPClient()
    class CustomAdapter extends DefaultAdapter {
        setHTTPClient() { return custom }
    }
    const outer = registerAdapter()
    const inner = registerAdapter({ adapter: new CustomAdapter() })
    function Identify() {
        return useHTTPClient() === custom ? "inner" : "outer"
    }
    const tree = createElement("div", null,
        createElement(Identify),
        createElement(MFrontAdapterProvider, { adapter: inner }, createElement(Identify)),
        createElement(Identify),
    )
    assert.equal(render(outer, tree), "<div>outerinnerouter</div>")
    assert.equal(inner.httpClient, custom)
    assert.notEqual(outer.httpClient, registerAdapter().httpClient)
})

test("HTTP access outside the provider explains how to register the client", () => {
    function Missing() {
        useHTTPClient()
        return null
    }
    assert.throws(() => renderToStaticMarkup(createElement(Missing)), error => {
        assert.ok(error instanceof MFrontException)
        assert.match(error.message, /MFrontAdapterProvider/)
        return true
    })
})

test("application loading is isolated, respects hidden work and preserves existing callbacks", async () => {
    class AppAdapter extends DefaultAdapter {
        setCentralUI() { return createElement(Loading) }
    }
    const pending = Promise.withResolvers()
    const callbacks = []
    const notifications = []
    const adapter = registerAdapter({
        adapter: new AppAdapter(),
        config: { apiBaseUrl: "/default" },
        http: {
            baseURL: "/override",
            onLoadingChange: (active, count) => callbacks.push([active, count]),
            transport: {
                async execute(request) {
                    if (request.url === "/wait") {
                        await pending.promise
                    }
                    return { statusCode: 200, headers: {}, body: request.baseURL }
                },
            },
        },
    })
    const other = registerAdapter({ adapter: new AppAdapter() })
    const unsubscribe = adapter.subscribeLoading(() => notifications.push(adapter.getLoadingCount()))
    const first = adapter.httpClient.request("/wait")
    const second = adapter.httpClient.request("/second")
    assert.equal(render(adapter, null), "<span>2</span>")
    assert.equal(render(other, null), "")
    assert.equal((await second).data, "/override")
    await adapter.httpClient.request("/hidden", { showLoader: false })
    assert.equal(render(adapter, null), "<span>1</span>")
    unsubscribe()
    pending.resolve()
    await first
    assert.equal(render(adapter, null), "")
    assert.deepEqual(notifications, [1, 2, 1])
    assert.deepEqual(callbacks, [[true, 1], [true, 2], [true, 1], [false, 0]])
})

test("the adapter can supply a Suspense fallback", () => {
    class CustomAdapter extends DefaultAdapter {
        setSuspense() { return "pending" }
    }
    const pending = new Promise(() => {})
    function Waiting() { throw pending }
    assert.equal(render(registerAdapter({ adapter: new CustomAdapter() }), createElement(Waiting)), "pending")
})

test("registration reads all five application adapter methods once", () => {
    const calls = []
    const client = createHTTPClient()
    class AppAdapter extends DefaultAdapter {
        setCentralUI() { calls.push("central"); return "central" }
        setSuspense() { calls.push("suspense"); return "pending" }
        setUIAdapter() { calls.push("ui"); return { action: {} } }
        setHTTPClient() { calls.push("http"); return client }
        setStaticConfig() { calls.push("static"); return { menus: ["Home"] } }
    }
    const app = registerAdapter({ adapter: new AppAdapter(), staticConfig: { menus: ["Fallback"] } })
    assert.deepEqual(calls.sort(), ["central", "http", "static", "suspense", "ui"])
    assert.equal(app.centralUI, "central")
    assert.equal(app.suspense, "pending")
    assert.deepEqual(app.uiAdapterData, { action: {} })
    assert.equal(app.httpClient, client)
    assert.deepEqual(app.context.get().staticConfig, { menus: ["Home"] })
    assert.equal(new DefaultAdapter().setStaticConfig(), undefined)
    assert.deepEqual(registerAdapter({ staticConfig: { id: 1 } }).context.get().staticConfig, { id: 1 })
})
