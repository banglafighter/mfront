import { MFrontException, type UIComponent } from "mfront-core"
import { createElement } from "mfront-runtime"
import { Outlet, type RouteObject } from "mfront-runtime/browser"
import { MFrontConst, Platform, type MRegistryOptions } from "../application/registry-options.ts"

const pageIdPrefix = "page:"
const catchAllPath = "*"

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
    private readonly pageAndLayout = new Map<string, RouteData>()
    private readonly explicitPages: { layout: string, page: RoutePage }[] = []
    private registering = false
    private readonly paths = new Map<string, RoutePage>()

    readonly options: MRegistryOptions

    constructor(options: MRegistryOptions = { platform: Platform.web }) {
        this.options = options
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
        return id.startsWith(pageIdPrefix) ? this.paths.get(id.slice(pageIdPrefix.length))?.title : undefined
    }

    setNotFoundPage(): PageComponent {
        return NotFound
    }

    setLayout(name: string, layout: LayoutComponent) {
        if (!this.pageAndLayout.has(name)) {
            this.pageAndLayout.set(name, { layoutName: name, layout, pages: [] })
        }
        return this
    }

    addRoute(layout: string, page: RoutePage) {
        const data = this.pageAndLayout.get(layout) ?? this.pageAndLayout.get(RequiredLayoutName.defaultLayout)
        if (!data) {
            throw new MFrontException("Unknown route layout: " + layout)
        }
        if (this.paths.has(page.url)) {
            throw new MFrontException("Duplicate route: " + page.url)
        }
        this.paths.set(page.url, page)
        if (!this.registering) {
            this.explicitPages.push({ layout: data.layoutName, page })
        }
        data.pages ??= []
        if (!data.pages.length) {
            // Preserve first-page registration order when layouts were declared earlier.
            this.pageAndLayout.delete(data.layoutName)
            this.pageAndLayout.set(data.layoutName, data)
        }
        data.pages.push(page)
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
        for (const data of this.pageAndLayout.values()) {
            data.pages = []
        }
        this.registering = true
        try {
            for (const { layout, page } of this.explicitPages) {
                this.addRoute(layout, page)
            }
            this.initAllLayout()
            this.registerRoute(this)
        } finally {
            this.registering = false
        }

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
        if (!this.paths.has(catchAllPath)) {
            fallback.push({ id: pageIdPrefix + catchAllPath, path: catchAllPath, element: createElement(this.setNotFoundPage()) })
        }
        if (!this.paths.has(MFrontConst.unauthorizedUrl)) {
            fallback.push({ id: pageIdPrefix + MFrontConst.unauthorizedUrl, path: MFrontConst.unauthorizedUrl, element: createElement(this.setUnauthorizedPage()) })
        }
        if (fallback.length) {
            routes.push({ ErrorBoundary, children: fallback })
        }
        return routes
    }
}
