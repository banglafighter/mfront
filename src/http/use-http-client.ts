import type { HTTPClient } from "mfront-core"
import { useMFrontAdapter } from "../application/adapter-provider.ts"

export function useHTTPClient(): HTTPClient {
    return useMFrontAdapter().httpClient
}
