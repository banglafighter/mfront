import assert from "node:assert/strict"
import { createServer } from "node:http"
import { once } from "node:events"
import { after, before, test } from "node:test"
import { axiosTransport, createHTTPClient } from "mfront"

const bytes = new Uint8Array([0, 255, 128, 42])
const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost")
    if (url.pathname === "/slow") {
        return
    }
    if (url.pathname === "/disconnect") {
        req.socket.destroy()
        return
    }
    if (url.pathname === "/report") {
        res.writeHead(200, {
            "Content-Type": "application/octet-stream",
            "Content-Disposition": "attachment; filename=report.bin",
            "Content-Length": bytes.length,
        })
        res.end(bytes)
        return
    }
    if (url.pathname === "/invalid") {
        res.end("not json")
        return
    }
    res.setHeader("Content-Type", "application/json")
    if (url.pathname === "/validation") {
        res.writeHead(422, { "X-Request-Id": "example" })
        res.end(JSON.stringify({ error: { name: "Required" } }))
        return
    }
    const chunks = []
    for await (const chunk of req) {
        chunks.push(chunk)
    }
    res.end(JSON.stringify({
        method: req.method,
        params: [...url.searchParams],
        marker: req.headers["x-test"],
        contentType: req.headers["content-type"],
        body: Buffer.concat(chunks).toString(),
    }))
})

let baseURL
before(async () => {
    server.listen(0, "127.0.0.1")
    await once(server, "listening")
    baseURL = "http://127.0.0.1:" + server.address().port
})

after(async () => {
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
})

function send(url, options = {}) {
    return axiosTransport.execute({ url, baseURL, method: "GET", timeout: 3000, ...options })
}

test("forwards query parameters, headers and prepared JSON without a business envelope", async () => {
    const body = JSON.stringify({ name: "Asha" })
    const result = await send("/student", {
        method: "POST",
        params: { page: 0, active: false, id: [1, 2], skip: undefined },
        headers: { "Content-Type": "application/json", "X-Test": "example" },
        body,
        responseType: "json",
    })
    assert.equal(result.statusCode, 200)
    assert.equal(result.error, undefined)
    assert.equal(result.body.method, "POST")
    assert.equal(result.body.marker, "example")
    assert.equal(result.body.body, body)
    assert.deepEqual(result.body.params, [["page", "0"], ["active", "false"], ["id", "1"], ["id", "2"]])
})

test("sends FormData with repeated file fields and upload progress", async () => {
    const form = new FormData()
    form.append("config", JSON.stringify({ enabled: false }))
    form.append("documents", new Blob(["first"]), "a.txt")
    form.append("documents", new Blob(["second"]), "b.txt")
    const uploads = []
    const result = await send("/upload", { method: "POST", body: form, onUploadProgress: p => uploads.push(p) })
    assert.equal(result.statusCode, 200)
    assert.match(result.body.contentType, /^multipart\/form-data; boundary=/)
    assert.match(result.body.body, /"enabled":false/)
    assert.match(result.body.body, /filename="a.txt"/)
    assert.match(result.body.body, /filename="b.txt"/)
    assert.equal(form.getAll("documents").length, 2)
    assert.equal(uploads.at(-1).percent, 100)
})

test("preserves binary bytes, attachment headers and download progress", async () => {
    const downloads = []
    const result = await send("/report", { responseType: "blob", onDownloadProgress: p => downloads.push(p) })
    assert.equal(result.body.type, "application/octet-stream")
    assert.deepEqual(new Uint8Array(await result.body.arrayBuffer()), bytes)
    assert.match(result.headers["content-disposition"], /report.bin/)
    assert.equal(downloads.at(-1).loaded, bytes.length)
    assert.equal(downloads.at(-1).percent, 100)
    const buffer = await send("/report", { responseType: "arraybuffer" })
    assert.ok(buffer.body instanceof ArrayBuffer)
    assert.deepEqual(new Uint8Array(buffer.body), bytes)
})

test("preserves non-2xx bodies and headers for response processors", async () => {
    const result = await send("/validation", { responseType: "json" })
    assert.equal(result.statusCode, 422)
    assert.equal(result.error.type, "http")
    assert.equal(result.headers["x-request-id"], "example")
    assert.deepEqual(result.body, { error: { name: "Required" } })
    const binary = await send("/validation", { responseType: "blob" })
    assert.deepEqual(JSON.parse(await binary.body.text()), result.body)
})

test("handles text and reports malformed JSON without losing the response", async () => {
    const result = await send("/invalid", { responseType: "json" })
    assert.equal(result.statusCode, 200)
    assert.equal(result.body, "not json")
    assert.equal(result.error.type, "serialization")
    const text = await send("/invalid", { responseType: "text" })
    assert.equal(text.body, "not json")
    assert.equal(text.error, undefined)
})

test("distinguishes timeout, cancellation and network failure", async () => {
    const timeout = await send("/slow", { timeout: 60 })
    assert.equal(timeout.error.type, "timeout")
    const controller = new AbortController()
    const received = once(server, "request", { signal: AbortSignal.timeout(3000) })
    const pending = send("/slow", { signal: controller.signal })
    await received
    controller.abort()
    const cancelled = await pending
    assert.equal(cancelled.error.type, "cancelled")
    const network = await send("/disconnect")
    assert.equal(network.error.type, "network")
    for (const result of [timeout, cancelled, network]) {
        assert.equal(result.statusCode, 0)
    }
})

test("the public client sends JSON and multipart and handles reports and JSON errors", async () => {
    const saved = []
    const http = createHTTPClient({ baseURL, saveDownload: (blob, file) => { saved.push(file) } })
    const post = await http.request("/student", { json: { score: 0 } })
    assert.equal(post.data.method, "POST")
    assert.equal(post.data.body, '{"score":0}')
    const upload = await http.request("/upload", { data: { photo: new File(["image"], "photo.jpg") } })
    assert.match(upload.data.body, /filename="photo.jpg"/)
    const download = await http.request("/report", { download: true })
    assert.equal(download.kind, "download")
    assert.equal(saved[0].name, "report.bin")
    const validation = await http.request("/validation", { download: true })
    assert.deepEqual(validation.raw, { error: { name: "Required" } })
    const preview = await http.request("/preview", { download: true })
    assert.equal(preview.kind, "data")
    assert.equal(preview.data.method, "GET")
    assert.equal(saved.length, 1)
})
