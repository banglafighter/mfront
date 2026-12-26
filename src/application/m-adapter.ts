import type { HTTPClient, UINode } from "mfront-core"
import { createHTTPClient, type HTTPClientOptions } from "../http/create-http-client.ts"

export class MAdapter<TUI = unknown> {
    setHTTPClient(options: HTTPClientOptions): HTTPClient {
        return createHTTPClient(options)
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
