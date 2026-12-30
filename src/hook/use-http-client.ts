import { useContext, type HTTPClient } from "mfront-runtime"
import { MFrontAdapterContext } from "mfront-ui"

export function useHTTPClient(): HTTPClient {
    const adapter = useContext(MFrontAdapterContext)
    if (!adapter) {
        throw new Error("No HTTP client registered. Wrap the component in MFrontAdapterProvider.")
    }
    return adapter.httpClient
}
