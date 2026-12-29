import { MFrontException } from "mfront-core"
import type { HTTPClient, MAppConfig, UINode } from "mfront-core"
import { createAppState, type AppContextStore } from "./app-context.ts"
import type { HTTPClientOptions } from "../http/create-http-client.ts"
import type { MAdapter } from "./m-adapter.ts"

export interface AdapterOptions<TConfig extends object = object, TUIAdapterData extends object = object> {
    config?: MAppConfig<TConfig>
    staticConfig?: object
    adapter: MAdapter<TUIAdapterData>
    http?: HTTPClientOptions
}

export interface MFrontAdapterData<TUIAdapterData extends object = object> {
    readonly context: AppContextStore
    readonly httpClient: HTTPClient
    readonly uiAdapterData: TUIAdapterData
    readonly centralUI: UINode
    readonly suspense: UINode
    readonly getLoadingCount: () => number
    readonly subscribeLoading: (notify: () => void) => () => void
}

export function registerAdapter<TConfig extends object = object, TUIAdapterData extends object = object>(options: AdapterOptions<TConfig, TUIAdapterData>): MFrontAdapterData<TUIAdapterData> {
    return initializeAdapter(options, createAppState(options?.config))
}

export function initializeAdapter<TConfig extends object, TUIAdapterData extends object>(options: AdapterOptions<TConfig, TUIAdapterData>, state: ReturnType<typeof createAppState>): MFrontAdapterData<TUIAdapterData> {
    if (!options?.adapter) {
        throw new MFrontException("An application adapter is required. Provide an instance of your MAdapter implementation.")
    }
    const { adapter, http } = options
    const { context, subscribeLoading } = state
    const { setStaticConfig, setUiAction } = context.get()
    const staticConfig = adapter.setStaticConfig() ?? options.staticConfig
    if (staticConfig) {
        setStaticConfig(staticConfig)
    }

    const uiAdapterData = adapter.setUIAdapter()
    if (!uiAdapterData || typeof uiAdapterData !== "object" || Array.isArray(uiAdapterData)) {
        throw new MFrontException("setUIAdapter() must return an object. Return {} when no UI components are needed.")
    }
    if ("action" in uiAdapterData) {
        const { action } = uiAdapterData
        if (action && typeof action === "object" && !Array.isArray(action)) {
            setUiAction(action)
        }
    }

    const httpClient = adapter.setHTTPClient({
        ...http,
        get baseURL() {
            return http?.baseURL ?? context.get().config.apiBaseUrl
        },
        onLoadingChange(active, count) {
            state.setRequestCount(count)
            http?.onLoadingChange?.(active, count)
        },
    })

    return {
        httpClient,
        uiAdapterData,
        centralUI: adapter.setCentralUI(),
        suspense: adapter.setSuspense(),
        context,
        getLoadingCount: () => context.get().loadingCount,
        subscribeLoading,
    }
}
