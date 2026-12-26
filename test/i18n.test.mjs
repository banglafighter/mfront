import assert from "node:assert/strict"
import { test } from "node:test"
import { renderToStaticMarkup } from "react-dom/server"
import { _t, activeLanguage, changeLanguage, createElement, loadTranslation, useI18n } from "mfront"

test("translations work outside the browser with English and key fallbacks", () => {
    assert.equal(activeLanguage(), "en")
    loadTranslation("en", { Save: "Save changes" })
    loadTranslation("bn", { Cancel: "বাতিল", Greeting: "স্বাগতম {{name}}" })
    changeLanguage("bn")
    assert.equal(activeLanguage(), "bn")
    assert.equal(_t("Greeting", { name: "Rahim" }), "স্বাগতম Rahim")
    assert.equal(_t("Save"), "Save changes")
    assert.equal(_t("Unknown label"), "Unknown label")
    loadTranslation("bn", { Cancel: "বাতিল করুন" })
    assert.equal(_t("Cancel"), "বাতিল করুন")
    assert.equal(_t("Greeting", { name: "A & B" }), "স্বাগতম A & B")
    changeLanguage("en")
})

test("useI18n works in a view without a UI kit or a browser", () => {
    function View() {
        useI18n()
        return createElement("span", null, _t("Welcome"))
    }
    loadTranslation("bn", { Welcome: "স্বাগতম" })
    changeLanguage("bn-BD")
    assert.equal(renderToStaticMarkup(createElement(View)), "<span>স্বাগতম</span>")
    changeLanguage("en")
})
