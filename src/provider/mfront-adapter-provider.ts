import type { UINode } from "mfront-core"
import { createElement } from "mfront-runtime"
import { MFrontAdapterContext, type MFrontAdapterData } from "mfront-ui"

interface ProviderProps {
    adapter: MFrontAdapterData
    children?: UINode
}

export function MFrontAdapterProvider({ adapter, children }: ProviderProps) {
    return createElement(MFrontAdapterContext.Provider, { value: adapter }, children)
}
