import { createStore, type HTTPClient, type MAppConfig, type UINode } from "mfront-core"
import type { HTTPClientOptions } from "../http/create-http-client.ts"
import { MAdapter } from "./m-adapter.ts"

export interface AdapterOptions<TConfig extends object = object, TUI = unknown> {
    config?: MAppConfig<TConfig>
    adapter?: MAdapter<TUI>
    http?: HTTPClientOptions
}

export interface MFrontAdapterData<TUI = unknown> {
    readonly httpClient: HTTPClient
    readonly uiAdapterData: TUI | undefined
    readonly centralUI: UINode
    readonly suspense: UINode
    readonly getLoadingCount: () => number
    readonly subscribeLoading: (notify: () => void) => () => void
}

export function registerAdapter<TConfig extends object = object, TUI = unknown>(options: AdapterOptions<TConfig, TUI> = {}): MFrontAdapterData<TUI> {
    const { adapter = new MAdapter<TUI>(), config, http } = options
    const loading = createStore(() => ({ count: 0 }))
    const httpClient = adapter.setHTTPClient({
        ...http,
        baseURL: http?.baseURL ?? config?.apiBaseUrl,
        onLoadingChange(active, count) {
            loading.set({ count })
            http?.onLoadingChange?.(active, count)
        },
    })

    return {
        httpClient,
        uiAdapterData: adapter.setUIAdapter(),
        centralUI: adapter.setCentralUI(),
        suspense: adapter.setSuspense(),
        getLoadingCount: () => loading.get().count,
        subscribeLoading: notify => loading.subscribe(notify),
    }
}
