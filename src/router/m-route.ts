import { MFrontException, type UIComponent } from "mfront-core"
import { createElement } from "mfront-runtime"
import { Outlet, type RouteObject } from "mfront-runtime/browser"

export type PageComponent = UIComponent<object>
export type LayoutComponent = UIComponent<object>

export interface RoutePage {
    url: string
    component: PageComponent
    pageKey?: string
    handle?: unknown
}

function NotFound() {
    return createElement("h1", null, "Page not found")
}

export abstract class MRoute {
    private readonly layouts = new Map<string, LayoutComponent>()
    private readonly pages = new Map<string, RoutePage[]>()
    private readonly paths = new Set<string>()

    abstract registerRoute(route: MRoute): void

    setDefaultLayout(): LayoutComponent {
        return Outlet
    }

    setPublicLayout(): LayoutComponent {
        return this.setDefaultLayout()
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
        this.paths.add(page.url)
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

        const routes: RouteObject[] = []
        for (const [name, pages] of this.pages) {
            routes.push({
                Component: this.layouts.get(name),
                children: pages.map(page => ({
                    path: page.url,
                    element: createElement(page.component, { key: page.pageKey }),
                    handle: page.handle,
                })),
            })
        }
        return routes
    }
}
