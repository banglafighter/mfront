import { MFrontException, type HTTPClient } from "mfront-core"
import { useLayoutEffect, useMemo } from "mfront-runtime"
import { useMFrontAdapter } from "../application/adapter-provider.ts"
import { createViewScope } from "./view-http-client.ts"

export function useHTTPClient(): HTTPClient {
    const { httpClient } = useMFrontAdapter()
    if (!httpClient) {
        throw new MFrontException("No HTTP client registered. Return a client from setHTTPClient().")
    }
    return httpClient
}

export function useViewHTTPClient(viewKey?: string | number): HTTPClient {
    const client = useHTTPClient()
    const scope = useMemo(() => createViewScope(client), [client, viewKey])
    useLayoutEffect(scope.mount, [scope])
    return scope.http
}
