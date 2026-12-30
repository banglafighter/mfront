import { createElement, RouterProvider, Suspense, useEffect, useRef, type createBrowserRouter } from "mfront-runtime"
import type { MFrontAdapterData } from "mfront-ui"
import type { MRegistry } from "../application/m-registry.ts"
import { MFrontAdapterProvider } from "../provider/mfront-adapter-provider.ts"

interface PageEngineProps {
    registry: MRegistry
    router: ReturnType<typeof createBrowserRouter>
    adapterData: MFrontAdapterData
    onRootCommitted?: () => void
}

export function MPageEngine({ registry, router, adapterData, onRootCommitted }: PageEngineProps) {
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
