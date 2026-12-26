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

## Axios transport

[Transport example](docs/axios-transport.adoc)

Import `axiosTransport` from `mfront` when you need the built-in implementation
of `HTTPTransport`. Its low-level `execute` method expects an explicit HTTP
method and a prepared request. Supply a JSON string and its content type for
JSON submissions. For uploads supply FormData and leave the boundary to Axios.
Timeouts are in milliseconds. Progress percentages can be absent.

Check `result.error` before processing `result.body`. HTTP errors preserve their
status, lower-case headers and response body. Failures without a response use
status zero. A blob response carries bytes, including when a report endpoint
returns a JSON error. The transport does not open a save dialog or interpret
application-specific success codes.

## HTTP client

Use [createHTTPClient](docs/http-client.adoc) for application requests.
It uses Axios by default and accepts a replacement transport.

```ts
import { createHTTPClient } from "mfront"

const http = createHTTPClient({ baseURL: "/api" })
const task = http.call("/students", { params: { page: 1 }, onSuccess: console.log })
```

[Register an application adapter and use the HTTP client in React](docs/application-adapter.adoc)

## Page titles and errors

```ts
import { MRoute } from "mfront"
import Home from "./home"
import ErrorPage from "./error-page"

class AppRoute extends MRoute {
    override registerRoute(route: MRoute) {
        route.addPublicRoute({ url: "/", component: Home, title: "Home" })
    }

    override setErrorPage() {
        return ErrorPage
    }
}
```

The browser title uses the page title, then `config.defaultTitle`, then the original HTML title.
A failed render or lazy import shows the error page inside the current layout.
If the layout itself fails, the error page replaces it. Unmatched URLs use `setNotFoundPage()`.

## Localization

[Register translations and switch languages](docs/localization.adoc) with
`loadTranslation()`, `_t()`, `changeLanguage()`, `activeLanguage()` and `useI18n()`.

## Application services

[Application context, manual loading, browser storage and pending navigation](docs/application-services.adoc)
