import { test } from "node:test"
import assert from "node:assert/strict"
import { MFront, MFrontConst, MRoute } from "mfront"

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

test("a layout registered before boot remains available to route registration", () => {
    const routes = new Routes().setLayout("public", page)
    assert.equal(routes.getRouteMapping()[0].Component, page)
})

test("explicit pages survive rebuilds, share the URL index and keep their titles", () => {
    const routes = new Routes().setLayout("custom", layout)
    routes.addRoute("custom", { url: "/early", component: page, title: "Early" })
    for (let i = 0; i < 2; i++) {
        const children = routes.getRouteMapping().flatMap(entry => entry.children)
        const early = children.filter(child => child.path === "/early")
        assert.equal(early.length, 1)
        assert.equal(routes.getPageTitle(early[0].id), "Early")
        assert.equal(children.filter(child => child.path === "/").length, 1)
    }
    const duplicate = new Routes().setLayout("custom", layout).addRoute("custom", { url: "/", component: page })
    assert.throws(() => duplicate.getRouteMapping(), /Duplicate route/)
})

test("invalid routes and missing mount points fail early", () => {
    const routes = new Routes()
    routes.getRouteMapping()
    assert.throws(() => routes.addPublicRoute({ url: "/", component: page }), /Duplicate route/)
    assert.throws(() => new Routes().addRoute("unknown", { url: "/x", component: page }), /Unknown route layout/)
    assert.throws(() => MFront.boot({ viewHolder: null }), /view holder/)
})

test("SEMS layouts, default fallback, platform and independent error pages survive repeated registration", () => {
    const privateLayout = () => null
    const authLayout = () => null
    const special = () => null
    const denied = () => null
    class App extends MRoute {
        setPrivateLayout() { return privateLayout }
        setAuthLayout() { return authLayout }
        setDefaultLayout() { return layout }
        setOtherLayout() { this.setLayout("custom", special).setLayout("custom", layout) }
        setUnauthorizedPage() { return denied }
        registerRoute(route) {
            route.addPrivateRoute({ url: "/dashboard", component: page, pageKey: "home" })
            route.addAuthRoute({ url: "/login", component: page })
            route.addRoute("custom", { url: "/custom", component: page }).addRoute("missing", { url: "/fallback", component: page })
        }
    }
    const app = new App({ platform: "mobile", appType: "Admission" })
    assert.equal(app.isMobile(), true)
    assert.equal(app.isWeb(), false)
    assert.equal(app.options.appType, "Admission")
    assert.equal(new Routes().getPlatform(), "web")
    for (const mapping of [app.getRouteMapping(), app.getRouteMapping()]) {
        assert.deepEqual(mapping.map(entry => entry.Component), [privateLayout, authLayout, special, layout, undefined])
        assert.equal(mapping[0].children[0].element.key, "home")
        assert.equal(mapping[3].children[0].path, "/fallback")
        assert.equal(mapping[4].children.find(entry => entry.path === MFrontConst.unauthorizedUrl).element.type, denied)
    }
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
