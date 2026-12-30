import { createBrowserRouter, createElement, createRoot } from "mfront-runtime"
import type { MFrontAdapterData } from "mfront-ui"
import type { MRegistry } from "../application/m-registry.ts"
import { initAppContext, useAppContext } from "../hook/use-app-context.ts"
import { MPageEngine, PageTitle } from "./m-page-engine.ts"

export interface BootProps {
    viewHolder: HTMLElement | null
    registry: MRegistry
    onRootCommitted?: () => void
}

export const MFront = {
    boot({viewHolder, registry, onRootCommitted}: BootProps) {
        if (!viewHolder) {
            return
        }
        const uiAdapterData = initAppContext(registry)
        const httpClient = registry.adapter.setHTTPClient()
        httpClient.setAppContext(useAppContext.get)

        const adapterData: MFrontAdapterData = {
            uiAdapterData: uiAdapterData,
            httpClient: httpClient,
        }
        const router = createBrowserRouter([{
            element: createElement(PageTitle, { route: registry.route, originalTitle: document.title }),
            children: registry.route.getRouteMapping(),
        }], {
            basename: registry.route.setBaseUrl() ?? "/",
        })
        const root = createRoot(viewHolder)
        root.render(createElement(MPageEngine, {
            registry: registry,
            router: router,
            adapterData: adapterData,
            onRootCommitted: onRootCommitted,
        }))
    },
}
