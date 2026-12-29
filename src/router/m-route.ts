import { env, MFrontException, type UIComponent } from "mfront-core"
import { createElement } from "mfront-runtime"
import { Outlet, type RouteObject } from "mfront-runtime/browser"
import { MFrontConst, Platform, type MRegistryOptions } from "../application/registry-options.ts"

const pageIdPrefix = "page:"
const catchAllPath = "*"
const alertProps = { role: "alert" }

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
    return createElement("h1", alertProps, "Unauthorized")
}

function NotFound() {
    return createElement("h1", null, "Page not found")
}

function RouteError() {
    return createElement("h1", alertProps, "Could not display this page")
}

export abstract class MRoute {
    private readonly pageAndLayout = new Map<string, RouteData>()
    private readonly paths = new Map<string, RoutePage>()
    private initialized = false

    readonly options: MRegistryOptions

    constructor(options?: MRegistryOptions) {
        this.options = { platform: options?.platform ?? env.app?.platform ?? Platform.web }
    }

    isMobile() {
        return this.getPlatform() === Platform.mobile
    }

    isWeb() {
        return this.getPlatform() === Platform.web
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
        this.setLayout(RequiredLayoutName.privateLayout, this.setPrivateLayout())
        this.setLayout(RequiredLayoutName.defaultLayout, this.setDefaultLayout())
        this.setLayout(RequiredLayoutName.authLayout, this.setAuthLayout())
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
        return this.paths.get(id)?.title
    }

    setNotFoundPage(): PageComponent {
        return NotFound
    }

    setLayout(layoutName: string, layout: LayoutComponent | null) {
        if (layout && !this.pageAndLayout.has(layoutName)) {
            this.pageAndLayout.set(layoutName, { layoutName, layout, pages: [] })
        }
        return this
    }

    addRoute(layoutName: string, page: RoutePage) {
        const layout = this.pageAndLayout.get(layoutName) ?? this.pageAndLayout.get(RequiredLayoutName.defaultLayout)
        if (!layout) {
            throw new MFrontException("Unknown route layout: " + layoutName)
        }
        const id = pageIdPrefix + page.url
        if (this.paths.has(id)) {
            throw new MFrontException("Duplicate route: " + page.url)
        }

        layout.pages ??= []
        if (layout.pages.length === 0) {
            this.pageAndLayout.delete(layout.layoutName)
            this.pageAndLayout.set(layout.layoutName, layout)
        }
        layout.pages.push(page)
        this.paths.set(id, page)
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
        if (this.initialized) {
            return this.getReactRouterMapping()
        }

        const initialLayouts = Array.from(this.pageAndLayout.values(), data => ({ ...data, pages: data.pages?.slice() }))
        const initialPaths = [...this.paths]
        try {
            this.initAllLayout()
            this.registerRoute(this)
            const routes = this.getReactRouterMapping()
            this.initialized = true
            return routes
        } catch (error) {
            this.pageAndLayout.clear()
            this.paths.clear()
            for (const layout of initialLayouts) {
                this.pageAndLayout.set(layout.layoutName, layout)
            }
            for (const [id, page] of initialPaths) {
                this.paths.set(id, page)
            }
            throw error
        }
    }

    private getReactRouterMapping(): RouteObject[] {
        const ErrorBoundary = this.setErrorPage()
        const routes: RouteObject[] = []
        for (const { layout, pages } of this.pageAndLayout.values()) {
            if (!pages?.length) {
                continue
            }
            routes.push({
                Component: layout,
                ErrorBoundary,
                children: pages.map(page => ({
                    id: pageIdPrefix + page.url,
                    path: page.url,
                    ErrorBoundary,
                    element: createElement(page.component, { key: page.pageKey }),
                    handle: page.handle,
                })),
            })
        }

        const fallback: RouteObject[] = []
        if (!this.paths.has(pageIdPrefix + catchAllPath)) {
            fallback.push({ id: pageIdPrefix + catchAllPath, path: catchAllPath, element: createElement(this.setNotFoundPage()) })
        }
        const unauthorized = MFrontConst.unauthorizedUrl
        if (!this.paths.has(pageIdPrefix + unauthorized)) {
            fallback.push({ id: pageIdPrefix + unauthorized, path: unauthorized, element: createElement(this.setUnauthorizedPage()) })
        }
        if (fallback.length) {
            routes.push({ ErrorBoundary, children: fallback })
        }
        return routes
    }
}
