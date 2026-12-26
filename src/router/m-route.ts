import { MFrontException, type UIComponent } from "mfront-core"
import { createElement } from "mfront-runtime"
import { Outlet, type RouteObject } from "mfront-runtime/browser"

export type PageComponent = UIComponent<object>
export type LayoutComponent = UIComponent<object>

export interface RoutePage {
    url: string
    component: PageComponent
    pageKey?: string
    title?: string
    handle?: unknown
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

    abstract registerRoute(route: MRoute): void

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
        this.layouts.set(name, layout)
    }

    addRoute(layout: string, page: RoutePage) {
        if (!this.layouts.has(layout)) {
            throw new MFrontException("Unknown route layout: " + layout)
        }
        if (this.paths.has(page.url)) {
            throw new MFrontException("Duplicate route: " + page.url)
        }
        this.paths.set(page.url, page)
        const entries = this.pages.get(layout) ?? []
        entries.push(page)
        this.pages.set(layout, entries)
    }

    addPublicRoute(page: RoutePage) {
        this.addRoute("public", page)
    }

    addDefaultRoute(page: RoutePage) {
        this.addRoute("default", page)
    }

    getRouteMapping(): RouteObject[] {
        this.paths.clear()
        this.pages.clear()
        this.setLayout("default", this.setDefaultLayout())
        this.setLayout("public", this.setPublicLayout())
        this.registerRoute(this)
        if (!this.paths.has("*")) {
            this.addDefaultRoute({ url: "*", component: this.setNotFoundPage() })
        }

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
        return routes
    }
}
