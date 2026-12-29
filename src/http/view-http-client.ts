import type { HTTPBatchOptions, HTTPCallbacks, HTTPClient, HTTPDownloadItem, HTTPPromiseRequest, HTTPRequest, HTTPResult, HTTPTask, HTTPTaskRequest } from "mfront-core"

export function createViewScope(client: HTTPClient) {
    let controller = new AbortController()

    function mount() {
        if (controller.signal.aborted) {
            controller = new AbortController()
        }
        const view = controller
        return () => view.abort()
    }

    function request<TData = unknown, TMeta = unknown>(url: string, options: HTTPTaskRequest<TData, TMeta>): HTTPTask
    function request<TData = unknown, TMeta = unknown>(url: string, options?: HTTPPromiseRequest): Promise<HTTPResult<TData, TMeta>>
    function request<TData = unknown, TMeta = unknown>(url: string, options?: HTTPRequest & HTTPCallbacks<TData, TMeta>): HTTPTask | Promise<HTTPResult<TData, TMeta>>
    function request(files: readonly HTTPDownloadItem[], options?: HTTPBatchOptions): HTTPTask
    function request<TData, TMeta>(url: string | readonly HTTPDownloadItem[], input: HTTPRequest & HTTPCallbacks<TData, TMeta> & HTTPBatchOptions = {}) {
        const signal = input.signal ? AbortSignal.any([controller.signal, input.signal]) : controller.signal
        if (typeof url === "string") {
            return client.request<TData, TMeta>(url, { ...input, signal })
        }
        return client.request(url, { ...input, signal })
    }

    return { mount, http: { request } satisfies HTTPClient }
}
