import { test } from "node:test"
import assert from "node:assert/strict"
import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { AbstractHTTPClient, MAdapter, MFrontAdapterProvider, registerAdapter, useHTTPClient } from "mfront"

test("the hook returns exactly the client chosen by the application", () => {
    const custom = { request() {}, call() {}, download() {} }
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
        async request(url) {
            return { kind: "data", isSuccess: true, statusCode: 200, headers: {}, data: url }
        }
    }
    const client = new FakeClient()
    let data
    await new Promise(resolve => client.call("/hello", { onSuccess: value => { data = value }, onFinally: resolve }))
    assert.equal(data, "/hello")
    const batch = await new Promise(resolve => client.download(["/a", "/b"], { onComplete: resolve }))
    assert.deepEqual(batch.results.map(result => result.data), ["/a", "/b"])
})

