import { MFrontException } from "mfront-core"
import { createElement, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "mfront-runtime"
import { createBrowserRouter, createRoot, Outlet, PageTitleContext, RouterProvider, useMatches } from "mfront-runtime/browser"
import { attachContext, createAppState, type AppContextStore } from "./app-context.ts"
import { MFrontAdapterProvider } from "./adapter-provider.ts"
import { initializeAdapter, type MFrontAdapterData } from "./register-adapter.ts"
import type { MRegistry } from "./m-registry.ts"

export interface BootOptions<R extends MRegistry = MRegistry> {
    viewHolder: HTMLElement | null
    registry: R
    basename?: string
    onRootCommitted?: () => void
}

type StaticSettings<R extends MRegistry> = NonNullable<ReturnType<R["adapter"]["setStaticConfig"]>> extends infer S extends object
    ? object extends S ? NonNullable<R["staticConfig"]> : S
    : never

function boot<R extends MRegistry>({ viewHolder, registry, basename, onRootCommitted }: BootOptions<R>) {
    if (!viewHolder) {
        throw new MFrontException("MFront.boot requires a view holder")
    }
    const { route } = registry
    const state = createAppState(registry.config)
    const context = state.context as AppContextStore<R["config"], StaticSettings<R>>
    let adapter: MFrontAdapterData

    const originalTitle = document.title
    const getDefaultTitle = () => state.context.get().config.defaultTitle

    function RootCommitObserver({ router }: { router: ReturnType<typeof createBrowserRouter> }) {
        const notified = useRef(false)
        useEffect(() => {
            if (notified.current) {
                return
            }
            notified.current = true
            onRootCommitted?.()
        }, [onRootCommitted])
        return createElement(RouterProvider, { router })
    }

    function Application() {
        const defaultTitle = useSyncExternalStore(context.subscribe, getDefaultTitle, getDefaultTitle)
        const page = useMatches().at(-1)
        const [pageTitle, setPageTitle] = useState<string>()
        const title = pageTitle ?? route.getPageTitle(page?.id ?? "") ?? defaultTitle ?? originalTitle
        useLayoutEffect(() => {
            document.title = title
        }, [title])

        useLayoutEffect(() => () => {
            document.title = originalTitle
        }, [])

        const outlet = createElement(PageTitleContext.Provider, { value: setPageTitle }, createElement(Outlet))
        const content = adapter.suspense == null ? createElement(Suspense, { fallback: null }, outlet) : outlet
        return createElement(MFrontAdapterProvider, { adapter }, content)
    }

    const detach = attachContext(state.context)
    let router: ReturnType<typeof createBrowserRouter> | undefined
    function dispose() {
        detach()
        router?.dispose()
    }
    try {
        adapter = initializeAdapter(registry, state)
        router = createBrowserRouter([{ Component: Application, children: route.getRouteMapping() }], { basename: basename ?? route.setBaseUrl() ?? undefined })
        const root = createRoot(viewHolder)
        root.render(createElement(RootCommitObserver, { router }))
        return {
            registry,
            context,
            httpClient: adapter.httpClient,
            unmount() {
                try {
                    root.unmount()
                } finally {
                    dispose()
                }
            },
        }
    } catch (error) {
        dispose()
        throw error
    }
}

export const MFront = { boot }
