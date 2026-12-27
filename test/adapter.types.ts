// tag::application-adapter[]
import { createElement, AxiosHTTPClient, type HTTPClientOptions, DefaultAdapter, MAdapter, MFrontAdapterProvider, registerAdapter, useHTTPClient, useLoadingCount } from "mfront"

function Loader() {
    return useLoadingCount() > 0 ? createElement("span", { role: "status" }, "Loading") : null
}

class AppAdapter extends MAdapter {
    override setHTTPClient(options: HTTPClientOptions) {
        return new AxiosHTTPClient(options)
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
        http.call("/students", { onSuccess: rows => { console.log(rows) } })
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

class TypedAdapter extends DefaultAdapter<{ locale: string }> {
    override setUIAdapter() {
        return { locale: "bn" }
    }
}

const registration = registerAdapter({ config: { currency: "BDT" }, adapter: new TypedAdapter() })
const locale: string | undefined = registration.uiAdapterData?.locale
// @ts-expect-error The framework URL field must be a string.
registerAdapter({ config: { apiBaseUrl: 12 } })
// @ts-expect-error A transport cannot replace the full client.
registerAdapter({ http: { transport: registration.httpClient } })

// @ts-expect-error The application must supply all four required methods.
class IncompleteAdapter extends MAdapter {}
