import { createStore, MFrontException, type MAppConfig, type MConfig, type MStaticConfig, type Store } from "mfront-core"
import { useCallback, useMemo, useSyncExternalStore } from "mfront-runtime"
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

type ContextPatch<C extends object, S extends object> = Partial<Pick<AppContext<C, S>, "config" | "staticConfig" | "uiAction" | "loadingCount">>
type ContextUpdate<C extends object, S extends object> = ContextPatch<C, S> | ((state: AppContext<C, S>) => ContextPatch<C, S>)

export interface AppContextStore<C extends object = object, S extends object = object> {
    get(): AppContext<C, S>
    set(update: ContextUpdate<C, S>): void
    subscribe: Store<AppContext<C, S>>["subscribe"]
}

export function createAppState(config: MConfig = {}, staticConfig?: object) {
    let manual = 0
    let requests = 0
    const store = createStore<AppContext>(set => ({
        config: { ...config },
        staticConfig: staticConfig && { ...staticConfig },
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
    const context: AppContextStore = {
        get: store.get,
        subscribe: store.subscribe,
        set(update) {
            const patch = typeof update === "function" ? update(store.get()) : update
            if (patch.loadingCount !== undefined) {
                if (!Number.isSafeInteger(patch.loadingCount) || patch.loadingCount < 0) {
                    throw new MFrontException("loadingCount must be a non-negative integer")
                }
                manual = Math.max(0, patch.loadingCount - requests)
            }
            store.set({ ...patch, loadingCount: manual + requests })
        },
    }
    return {
        context,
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

function activeStore<C extends object = object, S extends object = object>(): AppContextStore<C, S> {
    const context = applications.values().next().value
    if (!context || applications.size !== 1) {
        throw new MFrontException("useAppContext requires one active application. Use app.context for a specific application.")
    }
    return context as AppContextStore<C, S>
}

function getContext<C extends object = object, S extends object = object>() {
    return activeStore<C, S>().get()
}

function setContext<C extends object = object, S extends object = object>(update: ContextUpdate<C, S>) {
    activeStore<C, S>().set(update)
}

type Listener<T> = (current: T, previous: T) => void

function subscribe(listener: Listener<AppContext>): () => void
function subscribe<T>(selector: (state: AppContext) => T, listener: Listener<T>): () => void
function subscribe<T>(select: Listener<AppContext> | ((state: AppContext) => T), listener?: Listener<T>) {
    if (listener) {
        return activeStore().subscribe(select as (state: AppContext) => T, listener)
    }
    return activeStore().subscribe(select)
}

function useContextState<C extends object = object, S extends object = object>(): AppContext<C, S>
function useContextState<T>(select: (context: AppContext) => T): T
function useContextState<T>(select?: (context: AppContext) => T): AppContext | T {
    const { context } = useMFrontAdapter()
    const snapshot = useMemo(() => {
        if (!select) {
            return context.get
        }
        let previous: AppContext | undefined
        let selected: T
        return () => {
            const state = context.get()
            if (state !== previous) {
                selected = select(state)
                previous = state
            }
            return selected
        }
    }, [context, select])
    const subscribeSelected = useCallback((notify: () => void) => context.subscribe<AppContext | T>(snapshot, notify), [context, snapshot])
    return useSyncExternalStore<AppContext | T>(subscribeSelected, snapshot, snapshot)
}

export const useAppContext = Object.assign(useContextState, { get: getContext, set: setContext, subscribe })
