import type { HTTPClient, MStaticConfig, UINode } from "mfront-core"
import type { HTTPClientOptions } from "../http/abstract-http-client.ts"

export abstract class MAdapter<TUIAdapterData extends object, TStaticConfig extends object = object> {
    abstract setCentralUI(): UINode
    abstract setSuspense(): UINode
    abstract setUIAdapter(): TUIAdapterData
    abstract setHTTPClient(options: HTTPClientOptions): HTTPClient

    setStaticConfig(): MStaticConfig<TStaticConfig> | undefined {
        return undefined
    }
}
