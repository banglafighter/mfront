import assert from "node:assert/strict"
import { test } from "node:test"
import { renderToStaticMarkup } from "react-dom/server"
import { createElement, createStore } from "mfront"

test("the public store works as a React hook and a service", () => {
    const useCounter = createStore(() => ({ count: 7 }))
    function Counter() {
        const count = useCounter(state => state.count)
        return createElement("span", null, count)
    }
    assert.equal(renderToStaticMarkup(createElement(Counter)), "<span>7</span>")
    useCounter.set({ count: 9 })
    assert.equal(useCounter.get().count, 9)
})
