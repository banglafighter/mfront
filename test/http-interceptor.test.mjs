import assert from "node:assert/strict"
import { test } from "node:test"
import { createHTTPClient } from "./http-fixtures.mjs"

test("requests run in order and observers see processed results in reverse order", async () => {
    const events = []
    const original = Object.freeze({ "x-original": "1" })
    const http = createHTTPClient({
        interceptors: [
            {
                async onRequest(request) {
                    events.push("first")
                    return { ...request, headers: { ...request.headers, "x-locale": "bn" } }
                },
                onResponse: result => { events.push(result.data) },
            },
            {
                onRequest(request) { events.push(request.headers["x-locale"]) },
                onResponse(result, url) { events.push(url) },
            },
        ],
        transport: {
            async execute(request) {
                events.push(request.method, request.headers["x-original"], request.headers["x-locale"])
                return { statusCode: 200, headers: {}, body: { value: "processed" } }
            },
        },
        processor: {
            process(response) {
                return { kind: "data", isSuccess: true, statusCode: 200, headers: {}, data: response.body.value }
            },
        },
    })
    const result = await http.request("/students", { headers: original, json: false })
    assert.equal(result.data, "processed")
    assert.deepEqual(events, ["first", "bn", "POST", "1", "bn", "/students", "processed"])
    assert.deepEqual(original, { "x-original": "1" })
})

test("a request interceptor can stop dispatch and release loading", async () => {
    const events = []
    const http = createHTTPClient({
        interceptors: [{
            onRequest() { throw new Error("Blocked") },
            onError(failure) { events.push(failure.error.message) },
        }],
        onLoadingChange: (_, count) => events.push(count),
        transport: { execute() { events.push("sent") } },
    })
    const result = await http.request("/private")
    assert.equal(result.error.type, "interceptor")
    assert.deepEqual(events, [1, "Blocked", 0])
})

test("a failed observer does not replace a 401 or duplicate callbacks", async () => {
    const events = []
    const done = Promise.withResolvers()
    const http = createHTTPClient({
        transport: { execute: async () => ({ statusCode: 401, headers: {}, body: "Unauthorized" }) },
        interceptors: [
            { onError(result) { events.push(result.statusCode) } },
            { async onError() { throw new Error("observer failed") } },
        ],
        onCallbackError: cause => events.push(cause.message),
    })
    http.request("/private", {
        onError(error, result) { events.push(error.type, result.raw) },
        onFinally() { events.push("done"); done.resolve() },
    })
    await done.promise
    assert.deepEqual(events, ["observer failed", 401, "http", "Unauthorized", "done"])
})

test("abort while awaiting a request interceptor skips dispatch and error notifications", async () => {
    const gate = Promise.withResolvers()
    const done = Promise.withResolvers()
    const events = []
    const http = createHTTPClient({
        transport: { execute() { events.push("sent") } },
        interceptors: [{
            onRequest: () => gate.promise,
            onError() { events.push("failure") },
        }],
        onLoadingChange: (_, count) => events.push(count),
    })
    const task = http.request("/wait", {
        onCancel() { events.push("cancel") },
        onFinally: done.resolve,
    })
    task.cancel()
    gate.resolve()
    await done.promise
    assert.deepEqual(events, [1, 0, "cancel"])
})

test("download batches pass each file through the same interceptors", async () => {
    const events = []
    const done = Promise.withResolvers()
    const http = createHTTPClient({
        transport: { execute: async () => ({ statusCode: 200, headers: {}, body: new Blob(["data"]) }) },
        saveDownload() {},
        interceptors: [{
            onRequest(request) { events.push(request.url) },
            onResponse(result) { events.push(result.file.name) },
        }],
    })
    http.request(["/a", "/b"], { concurrency: 1, onFinally: done.resolve })
    await done.promise
    assert.deepEqual(events, ["/a", "a", "/b", "b"])
})
