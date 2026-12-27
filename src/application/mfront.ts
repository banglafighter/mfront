import { MFrontException } from "mfront-core"
import { createElement, Suspense, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "mfront-runtime"
import { createBrowserRouter, createRoot, Outlet, PageTitleContext, RouterProvider, useMatches } from "mfront-runtime/browser"
import type { AppContextStore } from "./app-context.ts"
import { MFrontAdapterProvider } from "./adapter-provider.ts"
import { registerAdapter } from "./register-adapter.ts"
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
    const adapter = registerAdapter(registry)
    const context = adapter.context as AppContextStore<R["config"], StaticSettings<R>>

    const originalTitle = document.title
    const getDefaultTitle = () => adapter.context.get().config.defaultTitle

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

        useEffect(() => {
            onRootCommitted?.()
        }, [])
        const outlet = createElement(PageTitleContext.Provider, { value: setPageTitle }, createElement(Outlet))
        const content = adapter.suspense == null ? createElement(Suspense, { fallback: null }, outlet) : outlet
        return createElement(MFrontAdapterProvider, { adapter }, content)
    }

    const router = createBrowserRouter([{ Component: Application, children: route.getRouteMapping() }], { basename })
    const root = createRoot(viewHolder)
    root.render(createElement(RouterProvider, { router }))
    return {
        registry,
        context,
        httpClient: adapter.httpClient,
        unmount() {
            root.unmount()
            router.dispose()
        },
    }
}

export const MFront = { boot }
