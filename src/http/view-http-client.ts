import type { HTTPClient } from "mfront-core"

export function createViewScope(client: HTTPClient) {
    let controller = new AbortController()

    function signal(external?: AbortSignal) {
        return external ? AbortSignal.any([external, controller.signal]) : controller.signal
    }

    const http: HTTPClient = {
        request(url, options) {
            return client.request(url, { ...options, signal: signal(options?.signal) })
        },
        call(url, options) {
            return client.call(url, { ...options, signal: signal(options?.signal) })
        },
        download(files, options) {
            return client.download(files, { ...options, signal: signal(options?.signal) })
        },
    }

    function mount() {
        if (controller.signal.aborted) {
            controller = new AbortController()
        }
        const current = controller
        return () => current.abort()
    }

    return { http, mount }
}
