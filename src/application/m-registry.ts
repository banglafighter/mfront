import type { MAppConfig, MStaticConfig } from "mfront-core"
import type { HTTPClientOptions } from "../http/create-http-client.ts"
import type { MRoute } from "../router/m-route.ts"
import type { MAdapter } from "./m-adapter.ts"

export interface MRegistry<TConfig extends object = object, TStatic extends object = object, TUI = unknown> {
    config: MAppConfig<TConfig>
    staticConfig?: MStaticConfig<TStatic>
    adapter: MAdapter<TUI>
    route: MRoute
    http?: HTTPClientOptions
}
