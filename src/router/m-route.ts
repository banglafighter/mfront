import { env, MFrontException, type UIComponent } from "mfront-core"
import { createElement, Outlet as PageSlot, type RouteObject } from "mfront-runtime"
import { MFrontConst, Platform, type MRegistryOptions, type UIPlatform } from "../application/registry-options.ts"

const RequiredLayoutName = {
    publicLayout: "public",
    protectedLayout: "protected",
    privateLayout: "private",
    defaultLayout: "default",
    authLayout: "auth",
} as const

const catchAllPath = "*"
const pageIdPrefix = "page:"

export type PageComponent<P = object> = UIComponent<P>
export type LayoutComponent<P = object> = UIComponent<P>

export abstract class MModule {
    abstract registerTranslation(): void
    abstract registerRoute(route: MRoute, platform: UIPlatform): void
}

export interface RoutePage {
    url: string
    component: PageComponent
    pageKey?: string
    handle?: unknown
    title?: string
}

export interface RouteData {
    layoutName: string
    layout: LayoutComponent
    pages: RoutePage[]
}

function NotFoundPage() {
    return createElement("h1", null, "Page not found")
}

function UnauthorizedPage() {
    return createElement("h1", { role: "alert" }, "Unauthorized")
}

function ErrorPage() {
    return createElement("h1", { role: "alert" }, "Could not display this page")
}

export abstract class MRoute {
    private readonly pageAndLayout = new Map<string, RouteData>()
    private readonly paths = new Map<string, RoutePage>()
    private initialized = false
    readonly options: MRegistryOptions

    constructor(options?: MRegistryOptions) {
        this.options = { platform: options?.platform ?? env.app?.platform ?? Platform.web }
    }

    abstract registerRoute(route: MRoute, platform: UIPlatform): void

    registerModule(Module: new () => MModule): void {
        const module = new Module()
        module.registerTranslation()
        module.registerRoute(this, this.getPlatform())
    }

    getPlatform() {
        return this.options.platform
    }

    isMobile() {
        return this.getPlatform() === Platform.mobile
    }

    isWeb() {
        return this.getPlatform() === Platform.web
    }

    setDefaultLayout(): LayoutComponent {
        return PageSlot
    }

    setPublicLayout(): LayoutComponent {
        return this.setDefaultLayout()
    }

    setProtectedLayout(): LayoutComponent | null {
        return null
    }

    setPrivateLayout(): LayoutComponent | null {
        return null
    }

    setAuthLayout(): LayoutComponent | null {
        return null
    }

    setOtherLayout(): void {}

    setNotFoundPage(): PageComponent {
        return NotFoundPage
    }

    setUnauthorizedPage(): PageComponent {
        return UnauthorizedPage
    }

    setErrorPage(): PageComponent {
        return ErrorPage
    }

    setBaseUrl(): string | null {
        return null
    }

    setLayout(layoutName: string, layout: LayoutComponent | null) {
        if (layout && !this.pageAndLayout.has(layoutName)) {
            this.pageAndLayout.set(layoutName, { layoutName, layout, pages: [] })
        }
        return this
    }

    initAllLayout() {
        this.setLayout(RequiredLayoutName.publicLayout, this.setPublicLayout())
        this.setLayout(RequiredLayoutName.protectedLayout, this.setProtectedLayout())
        this.setLayout(RequiredLayoutName.privateLayout, this.setPrivateLayout())
        this.setLayout(RequiredLayoutName.defaultLayout, this.setDefaultLayout())
        this.setLayout(RequiredLayoutName.authLayout, this.setAuthLayout())
        this.setOtherLayout()
    }

    addPublicRoute(page: RoutePage) {
        return this.addRoute(RequiredLayoutName.publicLayout, page)
    }

    addProtectedRoute(page: RoutePage) {
        return this.addRoute(RequiredLayoutName.protectedLayout, page)
    }

    addPrivateRoute(page: RoutePage) {
        return this.addRoute(RequiredLayoutName.privateLayout, page)
    }

    addDefaultRoute(page: RoutePage) {
        return this.addRoute(RequiredLayoutName.defaultLayout, page)
    }

    addAuthRoute(page: RoutePage) {
        return this.addRoute(RequiredLayoutName.authLayout, page)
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

        layout.pages.push(page)
        this.paths.set(id, page)
        return this
    }

    getPageTitle(id: string) {
        return this.paths.get(id)?.title
    }

    getRouteMapping(): RouteObject[] {
        if (this.initialized) {
            return this.getReactRouterMapping()
        }

        const pageCounts = new Map<string, number>()
        for (const [name, layout] of this.pageAndLayout) {
            pageCounts.set(name, layout.pages.length)
        }

        try {
            this.initAllLayout()
            this.registerRoute(this, this.getPlatform())
            const routes = this.getReactRouterMapping()
            this.initialized = true
            return routes
        } catch (error) {
            for (const [name, layout] of this.pageAndLayout) {
                const count = pageCounts.get(name)
                for (let i = count ?? 0; i < layout.pages.length; i++) {
                    this.paths.delete(pageIdPrefix + layout.pages[i].url)
                }
                if (count === undefined) {
                    this.pageAndLayout.delete(name)
                } else {
                    layout.pages.length = count
                }
            }
            throw error
        }
    }

    private getReactRouterMapping(): RouteObject[] {
        const ErrorBoundary = this.setErrorPage()
        const routes: RouteObject[] = []
        for (const { layout, pages } of this.pageAndLayout.values()) {
            if (!pages.length) {
                continue
            }
            routes.push({
                Component: layout,
                ErrorBoundary,
                children: pages.map(page => ({
                    id: pageIdPrefix + page.url,
                    path: page.url,
                    element: createElement(page.component, { key: page.pageKey }),
                    handle: page.handle,
                    ErrorBoundary,
                })),
            })
        }

        if (!this.paths.has(pageIdPrefix + MFrontConst.unauthorizedUrl)) {
            routes.push({ path: MFrontConst.unauthorizedUrl, Component: this.setUnauthorizedPage(), ErrorBoundary })
        }
        if (!this.paths.has(pageIdPrefix + catchAllPath)) {
            routes.push({ path: catchAllPath, Component: this.setNotFoundPage(), ErrorBoundary })
        }
        return routes
    }
}
