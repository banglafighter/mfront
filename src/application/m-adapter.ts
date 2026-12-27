import type { HTTPClient, MStaticConfig, UINode } from "mfront-core"
import type { HTTPClientOptions } from "../http/abstract-http-client.ts"
import { AxiosHTTPClient } from "../http/axios-http-client.ts"

export abstract class MAdapter<TUI = unknown, TStatic extends object = object> {
    abstract setCentralUI(): UINode
    abstract setSuspense(): UINode
    abstract setUIAdapter(): TUI
    abstract setHTTPClient(options: HTTPClientOptions): HTTPClient

    setStaticConfig(): MStaticConfig<TStatic> | undefined {
        return undefined
    }
}

export class DefaultAdapter<TUI = unknown> extends MAdapter<TUI | undefined> {
    setHTTPClient(options: HTTPClientOptions): HTTPClient {
        return new AxiosHTTPClient(options)
    }

    setUIAdapter(): TUI | undefined {
        return undefined
    }

    setCentralUI(): UINode {
        return null
    }

    setSuspense(): UINode {
        return null
    }
}
