import { TestAdapter } from "./http-fixtures.mjs"
import { test } from "node:test"
import assert from "node:assert/strict"
import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { AbstractHTTPClient, MAdapter, MFrontAdapterProvider, registerAdapter, useHTTPClient } from "mfront"

test("the hook returns exactly the client chosen by the application", () => {
    const custom = { request() {} }
    class AppAdapter extends MAdapter {
        setCentralUI() { return null }
        setSuspense() { return null }
        setUIAdapter() { return {} }
        setHTTPClient() {
            return custom
        }
    }
    const adapter = registerAdapter({ adapter: new AppAdapter() })
    function View() {
        assert.equal(useHTTPClient(), custom)
        return "registered"
    }
    assert.equal(renderToString(createElement(MFrontAdapterProvider, { adapter }, createElement(View))), "registered")
})

test("a custom request implementation inherits callback and batch handling", async () => {
    class FakeClient extends AbstractHTTPClient {
        async executeRequest(url) {
            return { kind: "data", isSuccess: true, statusCode: 200, headers: {}, data: url }
        }
    }
    const client = new FakeClient()
    assert.equal("call" in client, false)
    assert.equal("download" in client, false)
    let data
    await new Promise(resolve => client.request("/hello", { onSuccess: value => { data = value }, onFinally: resolve }))
    assert.equal(data, "/hello")
    const batch = await new Promise(resolve => client.request(["/a", "/b"], { onComplete: resolve }))
    assert.deepEqual(batch.results.map(result => result.data), ["/a", "/b"])
})

test("the hook rejects a provider without an HTTP client", () => {
    function View() {
        useHTTPClient()
        return null
    }
    assert.throws(() => renderToString(createElement(MFrontAdapterProvider, { adapter: {} }, createElement(View))), /No HTTP client registered/)
})

test("registration requires an application adapter", () => {
    assert.throws(() => registerAdapter({}), /application adapter is required/)
})

test("the registered client supports application policies for search, forms and session expiry", async () => {
    const sent = []
    const events = []
    const pagination = { page: 2, itemPerPage: 10, total: 11, totalPage: 2 }
    const app = registerAdapter({
        adapter: new TestAdapter(),
        config: { apiBaseUrl: "/api" },
        http: {
            onLoadingChange: active => events.push(active),
            interceptors: [{
                onRequest: req => ({ ...req, headers: { ...req.headers, authorization: "Bearer example" } }),
                onError: result => {
                    if (result.statusCode === 401) {
                        events.push("expired")
                    }
                },
            }],
            processor: {
                prepare: (_, req) => "json" in req ? { ...req, json: { data: req.json } } : req,
                process({ statusCode, headers, body }) {
                    if (body.status === "success") {
                        return { kind: "data", isSuccess: true, statusCode, headers, data: body.data, pagination: body.pagination }
                    }
                    return { kind: "error", isSuccess: false, statusCode, headers, error: { type: "business", message: body.message }, fieldErrors: body.error }
                },
            },
            async send(request) {
                sent.push(request)
                if (request.url === "/expired") {
                    return { statusCode: 401, headers: {}, body: { message: "Sign in again" } }
                }
                if (request.url === "/submit") {
                    return { statusCode: 200, headers: {}, body: { status: "error", message: "Invalid", error: { name: "Required" } } }
                }
                return { statusCode: 200, headers: {}, body: { status: "success", data: [{ id: 4 }], pagination } }
            },
        },
    })
    let http
    function Page() {
        http = useHTTPClient()
        return null
    }
    renderToString(createElement(MFrontAdapterProvider, { adapter: app }, createElement(Page)))
    const params = { search: "Ali", page: 2, "per-page": 10, "sort-field": "name", "sort-order": "asc", selected: 0 }
    const page = await http.request("/search", { params, showLoader: false })
    assert.equal(sent[0].baseURL, "/api")
    assert.equal(sent[0].headers.authorization, "Bearer example")
    assert.deepEqual(sent[0].params, params)
    assert.deepEqual(page.data, [{ id: 4 }])
    assert.deepEqual(page.pagination, pagination)
    assert.deepEqual(events, [])

    const failure = await new Promise(resolve => {
        http.request("/submit", { json: { name: "" }, onError: (_, result) => resolve(result) })
    })
    assert.deepEqual(JSON.parse(sent[1].body), { data: { name: "" } })
    assert.equal(failure.fieldErrors.name, "Required")
    const file = new File(["test"], "record.txt")
    await http.request("/upload", { data: { file } })
    assert.equal(sent[2].body.get("file").name, "record.txt")
    await http.request("/expired")
    assert.deepEqual(events, [true, false, true, false, true, "expired", false])
    assert.equal(app.getLoadingCount(), 0)
})

