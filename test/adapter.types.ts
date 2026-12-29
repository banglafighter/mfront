// tag::application-adapter[]
import { createElement, createHTTPClient, type HTTPClientOptions, MAdapter, MFrontAdapterProvider, registerAdapter, useHTTPClient, useLoadingCount } from "mfront"

function Loader() {
    return useLoadingCount() > 0 ? createElement("span", { role: "status" }, "Loading") : null
}

class AppAdapter extends MAdapter<object> {
    override setHTTPClient(options: HTTPClientOptions) {
        return createHTTPClient(options)
    }

    override setUIAdapter() {
        return {}
    }

    override setSuspense() {
        return "Loading…"
    }

    override setStaticConfig() {
        return { menus: ["Home"] }
    }

    override setCentralUI() {
        return createElement(Loader)
    }
}

function StudentPage() {
    const http = useHTTPClient()
    function load() {
        http.request("/students", { onSuccess: rows => { console.log(rows) } })
    }
    return createElement("button", { onClick: load }, "Load students")
}

function createApplication() {
    const adapter = registerAdapter({
        config: { apiBaseUrl: "/api" },
        adapter: new AppAdapter(),
        http: { timeout: 15000 },
    })
    const root = createElement(MFrontAdapterProvider, { adapter }, createElement(StudentPage))
    return { root, http: adapter.httpClient }
}
// end::application-adapter[]

function checkRegistration() {
    const adapter = new AppAdapter()
    // @ts-expect-error The framework URL field must be a string.
    registerAdapter({ adapter, config: { apiBaseUrl: 12 } })
    // @ts-expect-error A transport cannot replace the full client.
    registerAdapter({ adapter, http: { transport: adapter } })
    // @ts-expect-error Registration requires an explicit application adapter.
    registerAdapter({})
}

// @ts-expect-error The application must supply all four required methods.
class IncompleteAdapter extends MAdapter<object> {}

// @ts-expect-error The UI adapter type is mandatory even on an abstract subclass.
abstract class MissingUIType extends MAdapter {}

// @ts-expect-error A UI adapter cannot return undefined.
abstract class UndefinedUI extends MAdapter<undefined> {}
