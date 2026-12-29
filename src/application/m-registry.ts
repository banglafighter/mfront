import type { MAppConfig } from "mfront-core"
import type { MRoute } from "../router/m-route.ts"
import type { MAdapter } from "./m-adapter.ts"

export interface MRegistry<TConfig extends object = object> {
    config: MAppConfig<TConfig>
    adapter: MAdapter<object>
    route: MRoute
}
