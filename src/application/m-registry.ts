import type { MConfig } from "mfront-core"
import type { MRoute } from "../router/m-route.ts"
import type { MAdapter } from "./m-adapter.ts"

export interface MRegistry {
    config: MConfig
    adapter: MAdapter
    route: MRoute
}
