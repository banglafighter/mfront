import { MFrontException, type UIElement, type UINode } from "mfront-core"
import { createContext, createElement, Suspense, useContext, useSyncExternalStore } from "mfront-runtime"
import type { MFrontAdapterData } from "./register-adapter.ts"

const AdapterContext = createContext<MFrontAdapterData | null>(null)

export interface MFrontAdapterProviderProps {
    adapter: MFrontAdapterData
    children?: UINode
}

export function MFrontAdapterProvider({ adapter, children }: MFrontAdapterProviderProps): UIElement {
    const content = adapter.suspense == null ? children : createElement(Suspense, { fallback: adapter.suspense }, children)
    return createElement(AdapterContext.Provider, { value: adapter }, content, adapter.centralUI)
}

export function useMFrontAdapter(): MFrontAdapterData {
    const adapter = useContext(AdapterContext)
    if (!adapter) {
        throw new MFrontException("Wrap this component in MFrontAdapterProvider with a registered adapter.")
    }
    return adapter
}

export function useLoadingCount(): number {
    const adapter = useMFrontAdapter()
    return useSyncExternalStore(adapter.subscribeLoading, adapter.getLoadingCount, adapter.getLoadingCount)
}
