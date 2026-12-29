import assert from "node:assert/strict"
import { test } from "node:test"
import { createHTTPClient } from "./http-fixtures.mjs"

function success(body) {
    return { statusCode: 200, headers: {}, body }
}

test("a replacement transport receives normalized requests without mutating inputs", async () => {
    const http = createHTTPClient({ transport: { execute: async request => success(request) } })
    const params = Object.freeze({ page: 2, "per-page": 20 })
    const get = await http.request("/students", { params })
    assert.equal(get.data.method, "GET")
    assert.deepEqual(get.data.params, params)
    for (const json of [0, false, "", null]) {
        const result = await http.request("/save", { json })
        assert.equal(result.data.method, "POST")
        assert.equal(result.data.body, JSON.stringify(json))
    }
    const data = { documents: [new File(["a"], "a.txt"), new File(["b"], "b.txt")], count: 0, skip: undefined }
    const form = await http.request("/upload", { method: "PUT", data })
    assert.equal(form.data.method, "PUT")
    assert.equal(form.data.body.getAll("documents").length, 2)
    assert.equal(form.data.body.get("count"), "0")
    assert.equal(form.data.body.has("skip"), false)
    const prepared = await http.request("/upload", { data: form.data.body })
    assert.equal(prepared.data.body, form.data.body)
    const invalid = await http.request("/invalid", { data, json: {} })
    assert.equal(invalid.error.type, "serialization")
})

test("a backend processor controls JSON wrapping, pagination and field errors", async () => {
    const http = createHTTPClient({
        transport: { execute: async request => success(JSON.parse(request.body)) },
        processor: {
            prepare: (url, req) => ({ ...req, json: { data: req.json } }),
            process: ({ statusCode, headers, body }) => body.data.name
                ? { kind: "data", isSuccess: true, headers, statusCode, data: [body.data], pagination: { page: 1, total: 1, totalPage: 1, itemPerPage: 25 } }
                : { kind: "error", isSuccess: false, headers, statusCode, error: { type: "business", message: "Invalid" }, fieldErrors: { name: "Required" } },
        },
    })
    const result = await http.request("/student", { json: { name: "Ali" } })
    assert.equal(result.data[0].name, "Ali")
    assert.equal(result.pagination.total, 1)
    const failure = await http.request("/student", { json: {} })
    assert.equal(failure.statusCode, 200)
    assert.equal(failure.fieldErrors.name, "Required")
})

test("visible requests share a counter and cancellation finishes exactly once", async () => {
    const counts = []
    const events = []
    const ended = Promise.withResolvers()
    const waiting = Promise.withResolvers()
    const http = createHTTPClient({
        onLoadingChange: (_, count) => counts.push(count),
        transport: { execute: req => req.url === "/wait" ? waiting.promise : Promise.resolve(success(1)) },
    })
    const task = http.request("/wait", {
        onCancel: () => events.push("cancel"),
        onSuccess: () => events.push("success"),
        onFinally: () => { events.push("finally"); ended.resolve() },
    })
    await http.request("/visible")
    await http.request("/hidden", { showLoader: false })
    assert.equal(task.isPending, true)
    task.cancel()
    task.cancel()
    waiting.resolve(success(1))
    await ended.promise
    assert.equal(task.isCancelled, true)
    assert.equal(task.isPending, false)
    assert.deepEqual(events, ["cancel", "finally"])
    assert.deepEqual(counts, [1, 2, 1, 0])
})

test("callback failures do not reclassify a successful request", async () => {
    const events = []
    const ended = Promise.withResolvers()
    const http = createHTTPClient({
        transport: { execute: async () => success(1) },
        onCallbackError: error => events.push(error.message),
    })
    http.request("/test", {
        onStart: () => events.push("start"),
        onSuccess: async () => { throw new Error("callback") },
        onError: () => events.push("failure"),
        onFinally: () => { events.push("finally"); ended.resolve() },
    })
    await ended.promise
    assert.deepEqual(events, ["start", "callback", "finally"])
})

test("batch downloads bound concurrency, preserve input order and clean up the loader", async () => {
    const finished = Promise.withResolvers()
    let active = 0
    let peak = 0
    const counts = []
    const http = createHTTPClient({
        onLoadingChange: (_, count) => counts.push(count),
        transport: { execute: async req => {
            peak = Math.max(peak, ++active)
            await new Promise(resolve => setTimeout(resolve, req.url === "/first" ? 20 : 1))
            active--
            if (req.url === "/bad") {
                throw new Error("offline")
            }
            return { ...success(new Blob(["report"])), headers: { "content-disposition": "attachment; filename*=UTF-8''%E0%A6%95.pdf" } }
        } },
        saveDownload: () => {},
    })
    http.request(["/first", "/bad", { url: "/last", filename: "../last.pdf" }], { concurrency: 2, onComplete: finished.resolve })
    const summary = await finished.promise
    assert.equal(peak, 2)
    assert.equal(summary.completed, 3)
    assert.equal(summary.failed, 1)
    assert.equal(summary.results[0].file.name, "ক.pdf")
    assert.equal(summary.results[1].error.type, "network")
    assert.equal(summary.results[2].file.name, "last.pdf")
    assert.deepEqual(counts, [1, 0])
})

test("only lifecycle callbacks select task mode", async () => {
    const http = createHTTPClient({ transport: { execute: async () => success("ok") } })
    const result = http.request("/data", { onSuccess: undefined, onDownloadProgress() {}, onUploadProgress() {} })
    assert.equal((await result).data, "ok")
    for (const key of ["onStart", "onSuccess", "onError", "onDownload", "onCancel", "onFinally"]) {
        const task = http.request("/data", { [key]() {} })
        assert.equal(typeof task.cancel, "function", key)
    }
    await new Promise(resolve => setImmediate(resolve))
})
