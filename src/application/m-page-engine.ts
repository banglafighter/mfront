import { createElement, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "mfront-runtime"
import { Outlet, PageTitleContext, RouterProvider, useMatches, type createBrowserRouter } from "mfront-runtime/browser"
import type { MRoute } from "../router/m-route.ts"
import { MFrontAdapterProvider } from "./adapter-provider.ts"
import type { MFrontAdapterData } from "./register-adapter.ts"

interface PageEngineProps {
    adapter: MFrontAdapterData
    route: MRoute
    originalTitle: string
}

export function MPageEngine({ adapter, route, originalTitle }: PageEngineProps) {
    const { context } = adapter
    const getDefaultTitle = () => context.get().config.defaultTitle
    const defaultTitle = useSyncExternalStore(context.subscribe, getDefaultTitle, getDefaultTitle)
    const page = useMatches().at(-1)
    const [pageTitle, setPageTitle] = useState<string>()
    const title = pageTitle ?? route.getPageTitle(page?.id ?? "") ?? defaultTitle ?? originalTitle

    useLayoutEffect(() => {
        document.title = title
    }, [title])

    useLayoutEffect(() => () => {
        document.title = originalTitle
    }, [originalTitle])

    const view = createElement(PageTitleContext.Provider, { value: setPageTitle }, createElement(Outlet))
    const content = adapter.suspense == null ? createElement(Suspense, { fallback: null }, view) : view
    return createElement(MFrontAdapterProvider, { adapter }, content)
}

interface RootCommitProps {
    router: ReturnType<typeof createBrowserRouter>
    onRootCommitted?: () => void
}

export function RootCommitObserver({ router, onRootCommitted }: RootCommitProps) {
    const notified = useRef(false)
    useEffect(() => {
        if (!notified.current) {
            notified.current = true
            onRootCommitted?.()
        }
    }, [onRootCommitted])
    return createElement(RouterProvider, { router })
}
