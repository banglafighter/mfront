import { createStore, MFrontException, type MAppConfig, type MConfig, type MStaticConfig } from "mfront-core"
import { useSyncExternalStore } from "mfront-runtime"
import { useMFrontAdapter } from "./adapter-provider.ts"

export interface AppUIActions {}

export interface AppContext<C extends object = object, S extends object = object> {
    readonly uiAction?: Partial<AppUIActions>
    setUiAction(actions: Partial<AppUIActions>): void
    readonly config: Readonly<MAppConfig<C>>
    readonly staticConfig?: MStaticConfig<S>
    readonly loadingCount: number
    setConfig(patch: Partial<MAppConfig<C>>): void
    setStaticConfig(patch: Partial<S>): void
    startLoading(): void
    stopLoading(): void
}

export interface AppContextStore<C extends object = object, S extends object = object> {
    get(): AppContext<C, S>
    subscribe(listener: (state: AppContext<C, S>, previous: AppContext<C, S>) => void): () => void
}

export function createAppState(config: MConfig = {}, staticConfig?: object) {
    let manual = 0
    let requests = 0
    const store = createStore<AppContext>(set => ({
        config,
        staticConfig,
        setUiAction: actions => set(state => ({ uiAction: { ...state.uiAction, ...actions } })),
        loadingCount: 0,
        setConfig: patch => set(state => ({ config: { ...state.config, ...patch } })),
        setStaticConfig: patch => set(state => ({ staticConfig: { ...state.staticConfig, ...patch } })),
        startLoading() {
            manual++
            set({ loadingCount: manual + requests })
        },
        stopLoading() {
            if (manual > 0) {
                manual--
                set({ loadingCount: manual + requests })
            }
        },
    }))
    return {
        context: { get: store.get, subscribe: store.subscribe } as AppContextStore,
        subscribeLoading: (notify: () => void) => store.subscribe(state => state.loadingCount, notify),
        setRequestCount(count: number) {
            requests = count
            store.set({ loadingCount: manual + requests })
        },
    }
}

const applications = new Set<AppContextStore>()

export function attachContext(context: AppContextStore) {
    applications.add(context)
    return () => applications.delete(context)
}

function getContext<C extends object = object, S extends object = object>(): AppContext<C, S> {
    const context = applications.values().next().value
    if (!context || applications.size !== 1) {
        throw new MFrontException("useAppContext.get() requires one active application. Use app.context.get() for a specific application.")
    }
    return context.get() as AppContext<C, S>
}

function useContextState<C extends object = object, S extends object = object>(): AppContext<C, S>
function useContextState<T>(select: (context: AppContext) => T): T
function useContextState<T>(select?: (context: AppContext) => T): AppContext | T {
    const { context } = useMFrontAdapter()
    const state = useSyncExternalStore(context.subscribe, context.get, context.get)
    return select ? select(state) : state
}

export const useAppContext = Object.assign(useContextState, { get: getContext })
