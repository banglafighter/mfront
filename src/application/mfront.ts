import { MFrontException } from "mfront-core"
import { createElement } from "mfront-runtime"
import { createBrowserRouter, createRoot } from "mfront-runtime/browser"
import { attachContext, createAppState, type AppContextStore } from "./app-context.ts"
import { MPageEngine, RootCommitObserver } from "./m-page-engine.ts"
import { initializeAdapter } from "./register-adapter.ts"
import type { MRegistry } from "./m-registry.ts"

export interface BootOptions<R extends MRegistry = MRegistry> {
    viewHolder: HTMLElement | null
    registry: R
    basename?: string
    onRootCommitted?: () => void
}

type AdapterSettings<R extends MRegistry> = NonNullable<ReturnType<R["adapter"]["setStaticConfig"]>>

function boot<R extends MRegistry>({ viewHolder, registry, basename, onRootCommitted }: BootOptions<R>) {
    if (!viewHolder) {
        throw new MFrontException("MFront.boot requires a view holder")
    }
    const { route } = registry
    const state = createAppState(registry.config)
    const context = state.context as AppContextStore<R["config"], AdapterSettings<R>>
    const detach = attachContext(state.context)
    let router: ReturnType<typeof createBrowserRouter> | undefined

    function dispose() {
        detach()
        router?.dispose()
    }

    try {
        const adapter = initializeAdapter({ adapter: registry.adapter }, state)
        const element = createElement(MPageEngine, { adapter, route, originalTitle: document.title })
        const children = route.getRouteMapping()
        router = createBrowserRouter([{ element, children }], { basename: basename ?? route.setBaseUrl() ?? undefined })
        const root = createRoot(viewHolder)
        root.render(createElement(RootCommitObserver, { router, onRootCommitted }))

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
