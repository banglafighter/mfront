import { MFrontException, type UIComponent } from "mfront-core"
import { createElement } from "mfront-runtime"
import { Outlet, type RouteObject } from "mfront-runtime/browser"
import { MFrontConst, type MRegistryOptions } from "../application/registry-options.ts"

const RequiredLayoutName = {
    privateLayout: "private",
    publicLayout: "public",
    defaultLayout: "default",
    authLayout: "auth",
} as const

export type PageComponent<P = object> = UIComponent<P>
export type LayoutComponent<P = object> = UIComponent<P>

export interface RouteData {
    layoutName: string
    layout: LayoutComponent
    pages?: RoutePage[]
}

export interface RoutePage {
    url: string
    component: PageComponent
    pageKey?: string
    title?: string
    handle?: unknown
}

function Unauthorized() {
    return createElement("h1", { role: "alert" }, "Unauthorized")
}

function NotFound() {
    return createElement("h1", null, "Page not found")
}

function RouteError() {
    return createElement("h1", { role: "alert" }, "Could not display this page")
}

export abstract class MRoute {
    private readonly layouts = new Map<string, LayoutComponent>()
    private readonly pages = new Map<string, RoutePage[]>()
    private readonly paths = new Map<string, RoutePage>()

    readonly options: MRegistryOptions

    constructor(options: MRegistryOptions = { platform: "web" }) {
        this.options = options
    }

    isMobile() {
        return this.getPlatform() === "mobile"
    }

    isWeb() {
        return this.getPlatform() === "web"
    }

    getPlatform() {
        return this.options.platform
    }

    abstract registerRoute(route: MRoute): void

    setBaseUrl(): string | null {
        return null
    }

    setPrivateLayout(): LayoutComponent | null {
        return null
    }

    setAuthLayout(): LayoutComponent | null {
        return null
    }

    setOtherLayout(): void {}

    setUnauthorizedPage(): PageComponent {
        return Unauthorized
    }

    initAllLayout() {
        this.setLayout(RequiredLayoutName.publicLayout, this.setPublicLayout())
        const privateLayout = this.setPrivateLayout()
        if (privateLayout) {
            this.setLayout(RequiredLayoutName.privateLayout, privateLayout)
        }
        this.setLayout(RequiredLayoutName.defaultLayout, this.setDefaultLayout())
        const authLayout = this.setAuthLayout()
        if (authLayout) {
            this.setLayout(RequiredLayoutName.authLayout, authLayout)
        }
        this.setOtherLayout()
    }

    setDefaultLayout(): LayoutComponent {
        return Outlet
    }

    setPublicLayout(): LayoutComponent {
        return this.setDefaultLayout()
    }

    setErrorPage(): PageComponent {
        return RouteError
    }

    getPageTitle(id: string) {
        return this.paths.get(id.slice("page:".length))?.title
    }

    setNotFoundPage(): PageComponent {
        return NotFound
    }

    setLayout(name: string, layout: LayoutComponent) {
        if (!this.layouts.has(name)) {
            this.layouts.set(name, layout)
        }
        return this
    }

    addRoute(layout: string, page: RoutePage) {
        if (!this.layouts.has(layout)) {
            if (!this.layouts.has(RequiredLayoutName.defaultLayout)) {
                throw new MFrontException("Unknown route layout: " + layout)
            }
            layout = RequiredLayoutName.defaultLayout
        }
        if (this.paths.has(page.url)) {
            throw new MFrontException("Duplicate route: " + page.url)
        }
        this.paths.set(page.url, page)
        const entries = this.pages.get(layout) ?? []
        entries.push(page)
        this.pages.set(layout, entries)
        return this
    }

    addPrivateRoute(page: RoutePage) {
        this.addRoute(RequiredLayoutName.privateLayout, page)
    }

    addAuthRoute(page: RoutePage) {
        this.addRoute(RequiredLayoutName.authLayout, page)
    }

    addPublicRoute(page: RoutePage) {
        this.addRoute(RequiredLayoutName.publicLayout, page)
    }

    addDefaultRoute(page: RoutePage) {
        this.addRoute(RequiredLayoutName.defaultLayout, page)
    }

    getRouteMapping(): RouteObject[] {
        this.paths.clear()
        this.pages.clear()
        this.initAllLayout()
        this.registerRoute(this)

        const ErrorBoundary = this.setErrorPage()
        const routes: RouteObject[] = []
        for (const [name, pages] of this.pages) {
            routes.push({
                Component: this.layouts.get(name),
                ErrorBoundary,
                children: pages.map(page => ({
                    id: "page:" + page.url,
                    path: page.url,
                    ErrorBoundary,
                    element: createElement(page.component, { key: page.pageKey }),
                    handle: page.handle,
                })),
            })
        }
        const fallback: RouteObject[] = []
        if (!this.paths.has("*")) {
            fallback.push({ id: "page:*", path: "*", element: createElement(this.setNotFoundPage()) })
        }
        if (!this.paths.has(MFrontConst.unauthorizedUrl)) {
            fallback.push({ id: "page:" + MFrontConst.unauthorizedUrl, path: MFrontConst.unauthorizedUrl, element: createElement(this.setUnauthorizedPage()) })
        }
        if (fallback.length) {
            routes.push({ ErrorBoundary, children: fallback })
        }
        return routes
    }
}
