import { createStore, MFrontException, type MAppConfig, type MConfig, type MStaticConfig, type Store } from "mfront-core"
import { useCallback, useMemo, useSyncExternalStore } from "mfront-runtime"
import { useMFrontAdapter } from "./adapter-provider.ts"

export interface AppUIActions {}

export interface AppContext<C extends object = object, S extends object = object> {
    readonly uiAction?: AppUIActions
    setUiAction(actions: AppUIActions): void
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
    let requests = 0
    const store = createStore<AppContext>((set, get) => ({
        config: { ...config },
        staticConfig: staticConfig && { ...staticConfig },
        setUiAction: actions => set(state => ({ uiAction: { ...state.uiAction, ...actions } })),
        loadingCount: 0,
        setConfig: patch => set(state => ({ config: { ...state.config, ...patch } })),
        setStaticConfig: patch => set(state => ({ staticConfig: { ...state.staticConfig, ...patch } })),
        startLoading() {
            set(state => ({ loadingCount: state.loadingCount + 1 }))
        },
        stopLoading() {
            const count = get().loadingCount
            if (count > requests) {
                set({ loadingCount: count - 1 })
            }
        },
    }))
    const context: AppContextStore = {
        get: store.get,
        subscribe: store.subscribe,
        set(update) {
            const patch = typeof update === "function" ? update(store.get()) : update
            const count = patch.loadingCount === undefined ? store.get().loadingCount : patch.loadingCount
            if (!Number.isSafeInteger(count) || count < 0) {
                throw new MFrontException("loadingCount must be a non-negative integer")
            }
            store.set({ ...patch, loadingCount: Math.max(requests, count) })
        },
    }
    return {
        context,
        subscribeLoading: (notify: () => void) => store.subscribe(state => state.loadingCount, notify),
        setRequestCount(count: number) {
            const manual = store.get().loadingCount - requests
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
function subscribe<T>(...args: [Listener<AppContext>] | [(state: AppContext) => T, Listener<T>]) {
    const store = activeStore()
    return args.length === 1 ? store.subscribe(args[0]) : store.subscribe(args[0], args[1])
}

function createSnapshot<T>(context: AppContextStore, select: (state: AppContext) => T) {
    let state = context.get()
    let value = select(state)
    return () => {
        const next = context.get()
        if (next !== state) {
            value = select(next)
            state = next
        }
        return value
    }
}

function useContextState<C extends object = object, S extends object = object>(): AppContext<C, S>
function useContextState<T>(select: (context: AppContext) => T): T
function useContextState<T>(select?: (context: AppContext) => T): AppContext | T {
    const { context } = useMFrontAdapter()
    const snapshot = useMemo(() => select ? createSnapshot(context, select) : context.get, [context, select])
    const subscribeSelected = useCallback((notify: () => void) => context.subscribe<AppContext | T>(snapshot, notify), [context, snapshot])
    return useSyncExternalStore<AppContext | T>(subscribeSelected, snapshot, snapshot)
}

export const useAppContext = Object.assign(useContextState, { get: getContext, set: setContext, subscribe })
