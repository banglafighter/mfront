import type { MStaticConfig, UINode } from "mfront-core"
import { AxiosHTTPClient, type HTTPClient } from "mfront-runtime"
import type { UIAdapterData } from "mfront-ui"

export abstract class MAdapter<TStaticConfig = object> {
    abstract setCentralUI(): UINode
    abstract setSuspense(): UINode
    abstract setUIAdapter(): UIAdapterData

    setHTTPClient(): HTTPClient {
        return new AxiosHTTPClient()
    }

    setStaticConfig(): MStaticConfig<TStaticConfig> | undefined {
        return undefined
    }
}
