# mfront
Use `mfront` for application APIs, hooks, utilities and types. Use `mfront-ui` for UI components as they become available. React is a shared peer dependency.

```ts
import { createElement, StringUtil, useState } from "mfront"
import type { UIElement } from "mfront"

function Counter(): UIElement {
    const [count, setCount] = useState(0)
    const label = StringUtil.toHumanReadable("studentCount")
    return createElement("button", { onClick: () => setCount(count + 1) }, label, " ", count)
}
```

Use standard React names such as `Fragment`, `cloneElement` and `lazy`. The framework types include `UINode`, `UIElement`, `UIElementType`, `UIComponent`, `UIComponentProps` and `ScalarValue`.

Internal libraries use their direct dependencies. Application code should never need to import `mfront-core` or `mfront-runtime` directly.

## Shared state

```ts
import { createStore } from "mfront"

const useCounter = createStore<{ count: number }>(() => ({ count: 0 }))
useCounter.set(state => ({ count: state.count + 1 }))
const count = useCounter.get().count // 1
```

Inside a component, call `useCounter(state => state.count)` to subscribe.
Use `subscribe` outside React and call its returned cleanup function when done.
Use `reset()` to restore the initial state. Optional persistence accepts a
unique name, a field list and a synchronous storage adapter.

## Public settings

Declare each custom public key in the application's `publicEnvKeys` array.

```ts
import { env, EnvKey } from "mfront"

const api = env.string(EnvKey.API_BASE_URL, "/api")
const reviewsEnabled = env.boolean("ENABLE_REVIEWS", false)
const platform = env.app?.platform ?? "web"
```

Missing settings use your fallback. Invalid values throw. Use `env.required`
for a mandatory nonblank string and `createEnv` for isolated test inputs.

## Application configuration

Use `MConfig` for shared framework settings, `MAppConfig<T>` to preserve
application fields and `MStaticConfig<T>` for shallow readonly static data.

```ts
import type { MAppConfig, MStaticConfig } from "mfront"

type ShopSettings = { currency: string }
const settings: MAppConfig<ShopSettings> = { currency: "BDT", defaultTitle: "Books" }
const catalog: MStaticConfig<{ categories: readonly string[] }> = { categories: ["History"] }
```
