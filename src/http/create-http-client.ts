import type { HTTPClient, HTTPError, HTTPFailure, HTTPRequest, HTTPResult, RawHTTPResponse } from "mfront-core"
import { sendHTTPRequest } from "mfront-runtime/http"
import { AbstractHTTPClient, type HTTPClientOptions } from "./abstract-http-client.ts"
import { handleDownload } from "./download.ts"
import { prepareRequest } from "./request.ts"

export type { HTTPClientOptions } from "./abstract-http-client.ts"

export function createHTTPClient(options: HTTPClientOptions = {}): HTTPClient {
    return new DefaultHTTPClient(options)
}

function failure(error: HTTPError, response?: RawHTTPResponse): HTTPFailure<never> {
    return { kind: "error", isSuccess: false, statusCode: response?.statusCode ?? 0, headers: response?.headers ?? {}, raw: response?.body, error }
}

function cancelled() {
    return failure({ type: "cancelled", message: "Request cancelled" })
}

class DefaultHTTPClient extends AbstractHTTPClient {
    private readonly interceptors = [...(this.options.interceptors ?? [])]
    private readonly observers = [...this.interceptors].reverse()
    private readonly send = this.options.send ?? sendHTTPRequest

    protected async executeRequest<TData, TMeta>(url: string, input: HTTPRequest): Promise<HTTPResult<TData, TMeta>> {
        const visible = input.showLoader !== false
        if (visible) {
            this.loading(1)
        }
        try {
            const result = await this.execute(url, input)
            for (const observer of this.observers) {
                if (input.signal?.aborted || (result.kind === "error" && result.error.type === "cancelled")) {
                    break
                }
                try {
                    if (result.kind === "error") {
                        await observer.onError?.(result, url)
                    } else {
                        await observer.onResponse?.(result, url)
                    }
                } catch (error) {
                    this.report(error)
                }
            }
            if (input.signal?.aborted && result.kind !== "download") {
                return cancelled()
            }
            return result as HTTPResult<TData, TMeta>
        } finally {
            if (visible) {
                this.loading(-1)
            }
        }
    }

    private async execute(url: string, input: HTTPRequest): Promise<HTTPResult> {
        const { signal } = input
        const { processor, saveDownload } = this.options
        let response: RawHTTPResponse | undefined
        let stage: HTTPError["type"] = "serialization"
        try {
            signal?.throwIfAborted()
            const options = processor?.prepare ? await processor.prepare(url, input) : input
            signal?.throwIfAborted()
            let request = prepareRequest(url, { ...options, signal }, this.options)
            stage = "interceptor"
            for (const interceptor of this.interceptors) {
                if (interceptor.onRequest) {
                    const updated = await interceptor.onRequest(request)
                    signal?.throwIfAborted()
                    if (updated) {
                        request = { ...updated, signal }
                    }
                }
            }
            for (const key of ["onUploadProgress", "onDownloadProgress"] as const) {
                const notify = request[key]
                if (notify) {
                    request[key] = event => {
                        try {
                            if (!signal?.aborted) {
                                notify(event)
                            }
                        } catch (error) {
                            this.report(error)
                        }
                    }
                }
            }

            stage = "network"
            response = await this.send(request)
            if (signal?.aborted || response.error?.type === "cancelled") {
                return cancelled()
            }

            stage = "serialization"
            if (options.download) {
                const result = await handleDownload(url, options.download, response, saveDownload)
                if ("kind" in result) {
                    return result
                }
                response = result
            }
            signal?.throwIfAborted()
            const { statusCode, headers, error, body } = response
            if (processor && statusCode && (!error || error.type === "http")) {
                return await processor.process(response, options)
            }
            if (error || statusCode < 200 || statusCode >= 300) {
                return failure(error ?? { type: "http", message: "HTTP " + statusCode }, response)
            }
            return { kind: "data", isSuccess: true, statusCode, headers, data: body }
        } catch (cause) {
            if (signal?.aborted) {
                return cancelled()
            }
            return failure({ type: stage, message: cause instanceof Error ? cause.message : "Request failed", cause }, response)
        }
    }
}

/*
// tag::http-examples[]
import { createHTTPClient } from "mfront"

type Student = { id: number; name: string }

function studentService(baseURL: string, setLoading: (active: boolean) => void) {
    const http = createHTTPClient({ baseURL, timeout: 15000, onLoadingChange: setLoading })

    function search(search: string, render: (rows: Student[]) => void) {
        return http.request<Student[]>("/students", {
            params: { search, page: 1, "per-page": 25 },
            showLoader: false,
            onSuccess: render,
        })
    }

    function save(student: Student) {
        return http.request<Student>("/students/save", { json: student })
    }

    function upload(id: number, documents: File[]) {
        return http.request("/documents", { data: { id, documents } })
    }

    function reports() {
        return http.request(["/attendance", "/fees"], { concurrency: 2 })
    }

    return { search, save, upload, reports }
}
// end::http-examples[]
*/
