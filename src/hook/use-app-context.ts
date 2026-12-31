import type { MConfig, MStaticConfig } from "mfront-core"
import { createStore, type MStore } from "mfront-runtime"
import { registerUIState, type UIActionSpec, type UIAdapterData } from "mfront-ui"
import type { MRegistry } from "../application/m-registry.ts"

export interface AppConfig extends MConfig {}
export interface AppStaticConfig {}

export interface AppContext {
    config: AppConfig
    setConfig(config: Partial<AppConfig>): void
    uiAction?: Partial<UIActionSpec>
    setUiAction(action: Partial<UIActionSpec>): void
    staticConfig?: MStaticConfig<AppStaticConfig>
    setStaticConfig(config: Partial<AppStaticConfig>): void
    loadingCount: number
    startLoading(): void
    stopLoading(): void
}

export const useAppContext: MStore<AppContext> = createStore<AppContext>(set => ({
    config: {},
    setConfig: config => set(state => ({config: {...state.config, ...config}})),
    setUiAction: action => set(state => ({uiAction: {...state.uiAction, ...action}})),
    setStaticConfig: config => set(state => ({staticConfig: {...state.staticConfig, ...config}})),
    loadingCount: 0,
    startLoading: () => set(state => ({loadingCount: state.loadingCount + 1})),
    stopLoading: () => set(state => ({loadingCount: Math.max(0, state.loadingCount - 1)})),
}))

registerUIState(() => useAppContext.get())

export function initAppContext(registry: MRegistry): UIAdapterData {
    const { setConfig, setUiAction, setStaticConfig } = useAppContext.get()
    setConfig(registry.config)
    const ui = registry.adapter.setUIAdapter()
    if (ui.action) {
        setUiAction(ui.action)
    }
    const staticConfig = registry.adapter.setStaticConfig()
    if (staticConfig) {
        setStaticConfig(staticConfig)
    }
    return ui
}
