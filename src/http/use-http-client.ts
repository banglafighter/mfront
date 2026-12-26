import type { HTTPClient } from "mfront-core"
import { useLayoutEffect, useMemo } from "mfront-runtime"
import { createViewScope } from "./view-http-client.ts"
import { useMFrontAdapter } from "../application/adapter-provider.ts"

export function useHTTPClient(): HTTPClient {
    return useMFrontAdapter().httpClient
}

export function useViewHTTPClient(viewKey?: string | number): HTTPClient {
    const client = useHTTPClient()
    const scope = useMemo(() => createViewScope(client), [client, viewKey])
    useLayoutEffect(scope.mount, [scope])
    return scope.http
}
