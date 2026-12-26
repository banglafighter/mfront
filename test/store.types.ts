import { createStore } from "mfront"
import type { Store, StoreInitializer, StoreOptions, StoreStorage } from "mfront"

type Count = { count: number; increment: () => void }

function check(storage: StoreStorage) {
    const options: StoreOptions<Count> = { persist: { name: "test", fields: ["count"], storage } }
    const initializer: StoreInitializer<Count> = (set, get) => ({
        count: 0,
        increment: () => set({ count: get().count + 1 }),
    })
    const store: Store<Count> = createStore(initializer, options)
    const stop: () => void = store.subscribe(state => state.count, (current, previous) => current - previous)
    store.set(state => ({ count: state.count + 1 }))
    // @ts-expect-error Count must be numeric.
    store.set({ count: "one" })
    // @ts-expect-error Selectors can only access known state.
    store.subscribe(state => state.missing, () => {})
    // @ts-expect-error Only known state keys can be persisted.
    createStore(initializer, { persist: { name: "test", fields: ["missing"] } })
    stop()
}
