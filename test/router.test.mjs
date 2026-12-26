import { test } from "node:test"
import assert from "node:assert/strict"
import { MFront, MRoute } from "mfront"

const layout = () => null
const page = () => null

class Routes extends MRoute {
    setPublicLayout() {
        return layout
    }

    registerRoute(route) {
        route.addPublicRoute({ url: "/", component: page })
    }
}

test("route registration keeps the public layout, view and fallback across boots", () => {
    const routes = new Routes()
    for (const mapping of [routes.getRouteMapping(), routes.getRouteMapping()]) {
        assert.equal(mapping[0].Component, layout)
        assert.equal(mapping[0].children[0].element.type, page)
        assert.equal(mapping[1].children[0].path, "*")
    }
})

test("invalid routes and missing mount points fail early", () => {
    const routes = new Routes()
    routes.getRouteMapping()
    assert.throws(() => routes.addPublicRoute({ url: "/", component: page }), /Duplicate route/)
    assert.throws(() => routes.addRoute("unknown", { url: "/x", component: page }), /Unknown route layout/)
    assert.throws(() => MFront.boot({ viewHolder: null }), /view holder/)
})

test("page titles and error boundaries leave route handles and the 404 page intact", () => {
    const handle = { section: "help" }
    const error = () => null
    class HelpRoutes extends MRoute {
        setErrorPage() {
            return error
        }

        registerRoute(route) {
            route.addPublicRoute({ url: "/help/:id", title: "Help", component: page, handle })
        }
    }

    const routes = new HelpRoutes()
    const [layout, fallback] = routes.getRouteMapping()
    const help = layout.children[0]
    assert.equal(routes.getPageTitle(help.id), "Help")
    assert.equal(help.handle, handle)
    assert.equal(layout.ErrorBoundary, error)
    assert.equal(help.ErrorBoundary, error)
    assert.equal(routes.getPageTitle(fallback.children[0].id), undefined)
    assert.equal(fallback.children[0].element.type, routes.setNotFoundPage())
})
