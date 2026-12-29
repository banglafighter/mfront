import { MAdapter, createHTTPClient, type HTTPClientOptions, MFront, MRoute, useAppContext, useBrowserStorage, useNavigation, envValue, envAppConfig, type MRegistryOptions, type RouteData, type UIPlatform } from "mfront"

class PortalRoutes extends MRoute {
    override setPrivateLayout() { return () => null }
    override setAuthLayout() { return () => null }
    override setBaseUrl() { return "/portal" }
    override registerRoute(route: MRoute) {
        route.addPrivateRoute({ url: "/profile", component: () => null })
        route.addAuthRoute({ url: "/login", component: () => null })
    }
}

function checkPortal(options: MRegistryOptions, data: RouteData) {
    const routes = new PortalRoutes(options)
    const platform: UIPlatform = routes.getPlatform()
    routes.setLayout(data.layoutName, data.layout).addRoute(data.layoutName, { url: "/help", component: () => null })
    const title: string | undefined = useAppContext.get().config.defaultTitle
    const port: number = envValue("PORT", 0)
    const enabled: boolean = envAppConfig("enabled", false)
    useAppContext.set(state => ({ config: { ...state.config, defaultTitle: "Portal" } }))
    const off = useAppContext.subscribe(state => state.loadingCount, count => count.toFixed())
    off()
    // @ts-expect-error A numeric fallback returns a number.
    const invalid: string = envValue("PORT", 0)
}

function checkApplication(root: HTMLElement, route: MRoute) {
    const config = { currency: "BDT", defaultTitle: "Starter" }
    const staticConfig = { menus: ["Home"] }
    class AppAdapter extends MAdapter<object, typeof staticConfig> {
        override setCentralUI() { return null }
        override setSuspense() { return null }
        override setHTTPClient(options: HTTPClientOptions) { return createHTTPClient(options) }
        override setUIAdapter() { return {} }
        override setStaticConfig() {
            return staticConfig
        }
    }
    const app = MFront.boot({ viewHolder: root, registry: { config, route, adapter: new AppAdapter() } })
    const state = app.context.get()
    const currency: string = state.config.currency
    state.setConfig({ currency: "USD" })
    state.setStaticConfig({ menus: ["About"] })
    // @ts-expect-error Currency must remain a string.
    state.setConfig({ currency: 123 })
    // @ts-expect-error Menu entries must remain strings.
    state.setStaticConfig({ menus: [false] })
    const view = useAppContext<typeof config, typeof staticConfig>()
    const menu: string | undefined = view.staticConfig?.menus[0]
    const loading: number = useAppContext(context => context.loadingCount)
    const language: string | null = useBrowserStorage().get<string>("language")
    const status: "idle" | "loading" | "submitting" = useNavigation().state
}
