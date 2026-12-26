import type { HTTPBatchOptions, HTTPCallbacks, HTTPClient, HTTPDownloadItem, HTTPError, HTTPFailure, HTTPHeaders, HTTPInterceptor, HTTPProcessor, HTTPRequest, HTTPResult, HTTPTask, HTTPTransport, HTTPTransportResponse } from "mfront-core"
import { axiosTransport } from "./axios-transport.ts"
import { prepareRequest } from "./request.ts"
import { describeDownload, saveInBrowser, type SaveDownload } from "./download.ts"

export interface HTTPClientOptions {
    baseURL?: string
    headers?: HTTPHeaders
    timeout?: number
    transport?: HTTPTransport
    processor?: HTTPProcessor
    interceptors?: readonly HTTPInterceptor[]
    saveDownload?: SaveDownload
    onLoadingChange?: (loading: boolean, count: number) => void
    onCallbackError?: (cause: unknown) => void
}

function failure(error: HTTPError, response?: HTTPTransportResponse): HTTPFailure<never> {
    return { kind: "error", isSuccess: false, statusCode: response?.statusCode ?? 0, headers: response?.headers ?? {}, raw: response?.body, error }
}

function cancelled(): HTTPFailure<never> {
    return failure({ type: "cancelled", message: "Request cancelled" })
}

export function createHTTPClient(options: HTTPClientOptions = {}): HTTPClient {
    const { transport = axiosTransport, processor, saveDownload = saveInBrowser } = options
    const interceptors = [...(options.interceptors ?? [])]
    const observers = [...interceptors].reverse()
    let loading = 0

    function report(cause: unknown) {
        try {
            if (options.onCallbackError) {
                options.onCallbackError(cause)
            } else {
                console.error(cause)
            }
        } catch (error) {
            console.error(error)
        }
    }

    function changeLoading(delta: number) {
        loading += delta
        try {
            options.onLoadingChange?.(loading > 0, loading)
        } catch (cause) {
            report(cause)
        }
    }

    async function execute(url: string, input: HTTPRequest): Promise<HTTPResult> {
        const { signal } = input
        if (signal?.aborted) {
            return cancelled()
        }
        let response: HTTPTransportResponse | undefined
        let stage: HTTPError["type"] = "serialization"
        try {
            const request = processor?.prepare ? await processor.prepare(url, input) : input
            if (signal?.aborted) {
                return cancelled()
            }
            let prepared = prepareRequest(url, { ...request, signal }, options)
            stage = "interceptor"
            for (const interceptor of interceptors) {
                if (interceptor.onRequest) {
                    const updated = await interceptor.onRequest(prepared)
                    if (signal?.aborted) {
                        return cancelled()
                    }
                    if (updated) {
                        prepared = { ...updated, signal }
                    }
                }
            }
            for (const key of ["onUploadProgress", "onDownloadProgress"] as const) {
                const handler = prepared[key]
                if (handler) {
                    prepared[key] = progress => {
                        if (!signal?.aborted) {
                            try {
                                handler(progress)
                            } catch (cause) {
                                report(cause)
                            }
                        }
                    }
                }
            }
            stage = "network"
            response = await transport.execute(prepared)
            if (signal?.aborted || response.error?.type === "cancelled") {
                return cancelled()
            }
            const { statusCode, headers } = response
            stage = "serialization"
            if (request.download && response.body instanceof Blob) {
                const file = describeDownload(url, response, typeof request.download === "string" ? request.download : undefined)
                if (file) {
                    stage = "unknown"
                    await saveDownload(response.body, file)
                    return { kind: "download", isSuccess: true, statusCode, headers, file }
                }
                const text = await response.body.text()
                const contentType = headers["content-type"] || response.body.type
                const body = text && /[/+]json(?:;|$)/i.test(contentType) ? JSON.parse(text) : text
                response = { ...response, body }
            }
            if (signal?.aborted) {
                return cancelled()
            }
            if (processor && statusCode !== 0) {
                const result = await processor.process(response, request)
                return signal?.aborted ? cancelled() : result
            }
            if (response.error || statusCode < 200 || statusCode >= 300) {
                return failure(response.error ?? { type: "http", message: "HTTP " + statusCode }, response)
            }
            return { kind: "data", isSuccess: true, statusCode, headers, data: response.body }
        } catch (cause) {
            if (signal?.aborted) {
                return cancelled()
            }
            return failure({ type: stage, message: cause instanceof Error ? cause.message : "Request failed", cause }, response)
        }
    }

    async function request<TData, TMeta>(url: string, input: HTTPRequest = {}): Promise<HTTPResult<TData, TMeta>> {
        const visible = input.showLoader !== false
        if (visible) {
            changeLoading(1)
        }
        try {
            const result = await execute(url, input)
            for (const observer of observers) {
                if (input.signal?.aborted || (result.kind === "error" && result.error.type === "cancelled")) {
                    break
                }
                try {
                    if (result.kind === "error") {
                        await observer.onError?.(result, url)
                    } else {
                        await observer.onResponse?.(result, url)
                    }
                } catch (cause) {
                    report(cause)
                }
            }
            if (input.signal?.aborted && result.kind !== "download") {
                return cancelled()
            }
            return result as HTTPResult<TData, TMeta>
        } finally {
            if (visible) {
                changeLoading(-1)
            }
        }
    }

    function task(run: (signal: AbortSignal) => Promise<void>, finish?: () => void | Promise<void>, external?: AbortSignal): HTTPTask {
        const controller = new AbortController()
        const signal = external ? AbortSignal.any([external, controller.signal]) : controller.signal
        let pending = true
        let wasCancelled = false
        void run(signal).catch(report).finally(async () => {
            pending = false
            wasCancelled = signal.aborted
            await finish?.()
        }).catch(report)
        return {
            get isPending() { return pending },
            get isCancelled() { return pending ? signal.aborted : wasCancelled },
            cancel: () => {
                if (pending) {
                    controller.abort()
                }
            },
        }
    }

    function call<TData, TMeta>(url: string, input: HTTPRequest & HTTPCallbacks<TData, TMeta> = {}): HTTPTask {
        const { onStart, onSuccess, onError, onDownload, onCancel, onFinally, ...settings } = input
        return task(async signal => {
            if (onStart && !signal.aborted) {
                await onStart()
            }
            const result = await request<TData, TMeta>(url, { ...settings, signal })
            if (signal.aborted || (result.kind === "error" && result.error.type === "cancelled")) {
                await onCancel?.()
            } else if (result.kind === "error") {
                if (onError) {
                    await onError(result.error, result)
                } else {
                    report(new Error(result.error.message))
                }
            } else if (result.kind === "download") {
                await onDownload?.(result.file, result)
            } else {
                await onSuccess?.(result.data, result)
            }
        }, onFinally, input.signal)
    }

    function download(files: readonly HTTPDownloadItem[], batch: HTTPBatchOptions = {}): HTTPTask {
        const concurrency = batch.concurrency ?? 3
        if (!Number.isSafeInteger(concurrency) || concurrency < 1) {
            throw new RangeError("Concurrency must be a positive integer")
        }
        return task(async signal => {
            const results: HTTPResult[] = []
            let index = 0
            let completed = 0
            const visible = batch.showLoader !== false && files.some(item => typeof item === "string" || item.showLoader !== false)
            async function worker() {
                while (!signal.aborted && index < files.length) {
                    const position = index++
                    const item = files[position]
                    const settings = typeof item === "string" ? { url: item } : item
                    const { url, filename, ...input } = settings
                    const combined = input.signal ? AbortSignal.any([signal, input.signal]) : signal
                    results[position] = await request(url, {
                        ...input, signal: combined, download: filename || true, showLoader: false,
                    })
                    completed++
                    if (!signal.aborted) {
                        try {
                            await batch.onProgress?.({ completed, total: files.length, percent: completed / files.length * 100 })
                        } catch (cause) {
                            report(cause)
                        }
                    }
                }
            }
            if (visible) {
                changeLoading(1)
            }
            try {
                await Promise.all(Array.from({ length: Math.min(files.length, concurrency) }, worker))
            } finally {
                if (visible) {
                    changeLoading(-1)
                }
            }
            if (signal.aborted) {
                await batch.onCancel?.()
            } else {
                const failed = results.filter(result => !result.isSuccess).length
                await batch.onComplete?.({ completed, failed, results })
            }
        }, batch.onFinally, batch.signal)
    }

    return { request, call, download }
}

/*
// tag::http-examples[]
import { createHTTPClient } from "mfront"

type Student = { id: number; name: string }

function studentService(baseURL: string, setLoading: (active: boolean) => void) {
    const http = createHTTPClient({ baseURL, timeout: 15000, onLoadingChange: setLoading })

    function search(search: string, render: (rows: Student[]) => void) {
        return http.call<Student[]>("/students", {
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
        return http.download(["/attendance", "/fees"], { concurrency: 2 })
    }

    return { search, save, upload, reports }
}
// end::http-examples[]
*/
