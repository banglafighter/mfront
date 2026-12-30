import type { UIElement } from "mfront-core"
import { createElement, Outlet, RouterProvider, Suspense, useEffect, useLayoutEffect, useLocation, useMatches, useRef, useState, type createBrowserRouter } from "mfront-runtime"
import type { MFrontAdapterData } from "mfront-ui"
import type { MRegistry } from "../application/m-registry.ts"
import { MFrontAdapterProvider } from "../provider/mfront-adapter-provider.ts"
import { useAppContext } from "../hook/use-app-context.ts"
import { PageTitleContext } from "../router/route-hooks.ts"
import type { MRoute } from "../router/m-route.ts"

export function PageTitle({ route, originalTitle }: { route: MRoute, originalTitle: string }): UIElement {
    const page = useMatches().at(-1)
    const location = useLocation()
    const defaultTitle = useAppContext(state => state.config.defaultTitle)
    const [pageTitle, setPageTitle] = useState<string>()
    const title = pageTitle ?? route.getPageTitle(page?.id ?? "") ?? defaultTitle ?? originalTitle

    useLayoutEffect(() => {
        document.title = title
    }, [title])

    useLayoutEffect(() => {
        return () => setPageTitle(undefined)
    }, [location.key])

    return createElement(PageTitleContext.Provider, { value: setPageTitle }, createElement(Outlet))
}

interface PageEngineProps {
    registry: MRegistry
    router: ReturnType<typeof createBrowserRouter>
    adapterData: MFrontAdapterData
    onRootCommitted?: () => void
}

export function MPageEngine({ registry, router, adapterData, onRootCommitted }: PageEngineProps): UIElement {
    const { adapter } = registry
    const committed = useRef(false)
    useEffect(() => {
        if (!committed.current) {
            committed.current = true
            onRootCommitted?.()
        }
    }, [onRootCommitted])

    return createElement(MFrontAdapterProvider, { adapter: adapterData },
        createElement(Suspense, { fallback: adapter.setSuspense() }, createElement(RouterProvider, { router: router })),
        adapter.setCentralUI(),
    )
}
