import { MFrontException } from "mfront-core"
import { createElement, Suspense, useEffect } from "mfront-runtime"
import { createBrowserRouter, createRoot, Outlet, RouterProvider } from "mfront-runtime/browser"
import { ApplicationContext } from "./app-context.ts"
import { MFrontAdapterProvider } from "./adapter-provider.ts"
import { registerAdapter } from "./register-adapter.ts"
import type { MRegistry } from "./m-registry.ts"

export interface BootOptions<R extends MRegistry = MRegistry> {
    viewHolder: HTMLElement | null
    registry: R
    basename?: string
    onRootCommitted?: () => void
}

function boot<R extends MRegistry>({ viewHolder, registry, basename, onRootCommitted }: BootOptions<R>) {
    if (!viewHolder) {
        throw new MFrontException("MFront.boot requires a view holder")
    }
    const { config, staticConfig, route } = registry
    const adapter = registerAdapter(registry)
    const context = { config, staticConfig }

    function Application() {
        useEffect(() => {
            onRootCommitted?.()
        }, [])
        const outlet = createElement(Outlet)
        const content = adapter.suspense == null ? createElement(Suspense, { fallback: null }, outlet) : outlet
        return createElement(ApplicationContext.Provider, { value: context },
            createElement(MFrontAdapterProvider, { adapter }, content)
        )
    }

    const router = createBrowserRouter([{ Component: Application, children: route.getRouteMapping() }], { basename })
    const root = createRoot(viewHolder)
    root.render(createElement(RouterProvider, { router }))
    return {
        registry,
        httpClient: adapter.httpClient,
        unmount() {
            root.unmount()
            router.dispose()
        },
    }
}

export const MFront = { boot }
