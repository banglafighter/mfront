import type { HTTPClient, MAppConfig, UINode } from "mfront-core"
import { createAppState, type AppContextStore } from "./app-context.ts"
import type { HTTPClientOptions } from "../http/create-http-client.ts"
import { DefaultAdapter, type MAdapter } from "./m-adapter.ts"

export interface AdapterOptions<TConfig extends object = object, TUI = unknown> {
    config?: MAppConfig<TConfig>
    staticConfig?: object
    adapter?: MAdapter<TUI>
    http?: HTTPClientOptions
}

export interface MFrontAdapterData<TUI = unknown> {
    readonly context: AppContextStore
    readonly httpClient: HTTPClient
    readonly uiAdapterData: TUI | undefined
    readonly centralUI: UINode
    readonly suspense: UINode
    readonly getLoadingCount: () => number
    readonly subscribeLoading: (notify: () => void) => () => void
}

export function registerAdapter<TConfig extends object = object, TUI = unknown>(options: AdapterOptions<TConfig, TUI> = {}): MFrontAdapterData<TUI> {
    const { adapter = new DefaultAdapter<TUI>(), config, http } = options
    const state = createAppState(config, adapter.setStaticConfig() ?? options.staticConfig)
    const httpClient = adapter.setHTTPClient({
        ...http,
        get baseURL() {
            return http?.baseURL ?? state.context.get().config.apiBaseUrl
        },
        onLoadingChange(active, count) {
            state.setRequestCount(count)
            http?.onLoadingChange?.(active, count)
        },
    })

    return {
        httpClient,
        uiAdapterData: adapter.setUIAdapter(),
        centralUI: adapter.setCentralUI(),
        suspense: adapter.setSuspense(),
        context: state.context,
        getLoadingCount: () => state.context.get().loadingCount,
        subscribeLoading: state.subscribeLoading,
    }
}
