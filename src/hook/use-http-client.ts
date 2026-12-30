import { MFrontException } from "mfront-core"
import { useContext, type HTTPClient } from "mfront-runtime"
import { MFrontAdapterContext } from "mfront-ui"

export function useHTTPClient(): HTTPClient {
    const adapter = useContext(MFrontAdapterContext)
    if (!adapter) {
        throw new MFrontException("No HTTP client registered. Wrap the component in MFrontAdapterProvider.")
    }
    return adapter.httpClient
}
