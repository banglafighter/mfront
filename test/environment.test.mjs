import assert from "node:assert/strict"
import { test } from "node:test"
import { createEnv, env, EnvKey, ENV_KEY, envValue, envAppConfig } from "mfront"

test("SEMS readers accept runtime settings without altering the strict Vite reader", () => {
    globalThis.MFRONT_TEST_URL = "/runtime"
    globalThis.__APP_CONFIG__ = { flag: false, count: 0 }
    try {
        assert.equal(ENV_KEY, EnvKey)
        assert.equal(envValue("MFRONT_TEST_URL"), "/runtime")
        assert.equal(env.get("MFRONT_TEST_URL"), undefined)
        assert.equal(envAppConfig("flag", true), false)
        assert.equal(envAppConfig("count", 1), 0)
        assert.equal(envAppConfig("missing", "fallback"), "fallback")
    } finally {
        delete globalThis.MFRONT_TEST_URL
        delete globalThis.__APP_CONFIG__
    }
})

test("primitive fallbacks determine runtime types for environment and app settings", t => {
    globalThis.MFRONT_TEST_PORT = "1204"
    globalThis.__APP_CONFIG__ = { enabled: "false", port: "1204", invalid: "bad", blank: " " }
    t.after(() => {
        delete globalThis.MFRONT_TEST_PORT
        delete globalThis.__APP_CONFIG__
    })
    assert.equal(envValue("MFRONT_TEST_PORT", 0), 1204)
    assert.equal(envValue("MFRONT_TEST_PORT", ""), "1204")
    assert.equal(envAppConfig("enabled", true), false)
    assert.equal(envAppConfig("port", 0), 1204)
    assert.equal(envAppConfig("invalid", 3000), 3000)
    assert.equal(envAppConfig("blank", 3000), 3000)
})

test("the reader works outside Vite and ignores inherited and process values", () => {
    assert.equal(env.app, undefined)
    assert.equal(env.get("PATH"), undefined)
    assert.equal(env.has("constructor"), false)
    assert.equal(env.string(EnvKey.API_BASE_URL, "/api"), "/api")
    assert.equal(env.boolean("ABSENT", false), false)
    assert.equal(env.number("ABSENT", 0), 0)
})

test("application readers preserve explicit false, zero and empty strings", () => {
    const shop = createEnv({ FLAG: "False", COUNT: "0", TEXT: "", ON: "1", OFF: "0" })
    const portal = createEnv({ FLAG: "true" })
    assert.equal(shop.boolean("FLAG", true), false)
    assert.equal(portal.boolean("FLAG", false), true)
    assert.equal(shop.boolean("ON", false), true)
    assert.equal(shop.boolean("OFF", true), false)
    assert.equal(shop.number("COUNT", 20), 0)
    assert.equal(shop.string("TEXT", "fallback"), "")
    assert.equal(shop.has("TEXT"), true)
    assert.throws(() => shop.required("TEXT"), /TEXT/)
    assert.throws(() => shop.required("MISSING"), /MISSING/)
    assert.equal(shop.required("FLAG"), "False")
})

test("invalid values fail by key without echoing the value", () => {
    const reader = createEnv({ FLAG: "other", COUNT: "Infinity", BLANK: " ", BAD: "{", LIST: "[1]", OBJECT: "{}" })
    assert.throws(() => reader.boolean("FLAG", true), /^TypeError: Invalid boolean for FLAG$/)
    assert.throws(() => reader.number("COUNT", 3), /COUNT/)
    assert.throws(() => reader.number("BLANK", 3), /BLANK/)
    assert.throws(() => reader.json("BAD", Array.isArray, []), /Invalid JSON for BAD/)
    assert.throws(() => reader.json("OBJECT", Array.isArray, []), /structure for OBJECT/)
    assert.deepEqual(reader.json("LIST", Array.isArray, []), [1])
    assert.deepEqual(reader.json("ABSENT", Array.isArray, []), [])
})
