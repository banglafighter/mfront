import type { HTTPBatchOptions, HTTPCallbacks, HTTPClient, HTTPDownloadItem, HTTPHeaders, HTTPInterceptor, HTTPProcessor, HTTPPromiseRequest, HTTPRequest, HTTPResult, HTTPTask, HTTPTaskRequest, PreparedHTTPRequest, RawHTTPResponse } from "mfront-core"
import type { SaveDownload } from "./download.ts"

export interface HTTPClientOptions {
    baseURL?: string
    headers?: HTTPHeaders
    timeout?: number
    send?: (request: PreparedHTTPRequest) => Promise<RawHTTPResponse>
    processor?: HTTPProcessor
    interceptors?: readonly HTTPInterceptor[]
    saveDownload?: SaveDownload
    onLoadingChange?: (active: boolean, count: number) => void
    onCallbackError?: (cause: unknown) => void
}

export abstract class AbstractHTTPClient implements HTTPClient {
    protected readonly options: HTTPClientOptions
    private pending = 0

    constructor(options: HTTPClientOptions = {}) {
        this.options = options
    }

    protected abstract executeRequest<TData, TMeta>(url: string, input: HTTPRequest): Promise<HTTPResult<TData, TMeta>>

    request<TData = unknown, TMeta = unknown>(url: string, options: HTTPTaskRequest<TData, TMeta>): HTTPTask
    request<TData = unknown, TMeta = unknown>(url: string, options?: HTTPPromiseRequest): Promise<HTTPResult<TData, TMeta>>
    request<TData = unknown, TMeta = unknown>(url: string, options?: HTTPRequest & HTTPCallbacks<TData, TMeta>): HTTPTask | Promise<HTTPResult<TData, TMeta>>
    request(files: readonly HTTPDownloadItem[], options?: HTTPBatchOptions): HTTPTask
    request<TData, TMeta>(url: string | readonly HTTPDownloadItem[], input: HTTPRequest & HTTPCallbacks<TData, TMeta> & HTTPBatchOptions = {}) {
        if (typeof url !== "string") {
            return this.batch(url, input)
        }

        const { onStart, onSuccess, onError, onDownload, onCancel, onFinally, ...options } = input
        if (!onStart && !onSuccess && !onError && !onDownload && !onCancel && !onFinally) {
            return this.executeRequest<TData, TMeta>(url, options)
        }
        return this.task(input, async signal => {
            if (onStart && !signal.aborted) {
                await onStart()
            }
            const result = await this.executeRequest<TData, TMeta>(url, { ...options, signal })
            if (signal.aborted || (result.kind === "error" && result.error.type === "cancelled")) {
                await onCancel?.()
            } else if (result.kind === "data") {
                await onSuccess?.(result.data, result)
            } else if (result.kind === "download") {
                await onDownload?.(result.file, result)
            } else if (onError) {
                await onError(result.error, result)
            } else {
                this.report(new Error(result.error.message))
            }
        })
    }

    protected report(error: unknown) {
        try {
            const report = this.options.onCallbackError ?? console.error
            report(error)
        } catch (cause) {
            console.error(cause)
        }
    }

    protected loading(change: 1 | -1) {
        this.pending += change
        try {
            this.options.onLoadingChange?.(this.pending > 0, this.pending)
        } catch (error) {
            this.report(error)
        }
    }

    private task(options: Pick<HTTPBatchOptions, "signal" | "onFinally">, run: (signal: AbortSignal) => Promise<void>): HTTPTask {
        const controller = new AbortController()
        const signal = options.signal ? AbortSignal.any([controller.signal, options.signal]) : controller.signal
        let pending = true
        let cancelled = false
        void run(signal).catch(error => this.report(error)).finally(() => {
            pending = false
            cancelled = signal.aborted
            return options.onFinally?.()
        }).catch(error => this.report(error))

        return {
            get isPending() { return pending },
            get isCancelled() { return pending ? signal.aborted : cancelled },
            cancel: () => {
                if (pending) {
                    controller.abort()
                }
            },
        }
    }

    private batch(files: readonly HTTPDownloadItem[], options: HTTPBatchOptions) {
        const limit = options.concurrency ?? 3
        if (!Number.isSafeInteger(limit) || limit < 1) {
            throw new RangeError("Concurrency must be a positive integer")
        }
        return this.task(options, async signal => {
            const results: HTTPResult[] = []
            let completed = 0
            const queue = files.entries()
            const worker = async () => {
                for (const [index, item] of queue) {
                    if (signal.aborted) {
                        return
                    }
                    const { url, filename, ...input } = typeof item === "string" ? { url: item } : item
                    results[index] = await this.executeRequest(url, {
                        ...input,
                        signal: input.signal ? AbortSignal.any([input.signal, signal]) : signal,
                        showLoader: false,
                        download: filename || true,
                    })
                    completed++
                    if (!signal.aborted && options.onProgress) {
                        try {
                            await options.onProgress({ completed, total: files.length, percent: completed * 100 / files.length })
                        } catch (error) {
                            this.report(error)
                        }
                    }
                }
            }
            const visible = options.showLoader !== false && files.some(file => typeof file === "string" || file.showLoader !== false)
            if (visible) {
                this.loading(1)
            }
            try {
                await Promise.all(Array.from({ length: Math.min(limit, files.length) }, worker))
            } finally {
                if (visible) {
                    this.loading(-1)
                }
            }
            if (signal.aborted) {
                await options.onCancel?.()
            } else {
                await options.onComplete?.({ completed, failed: results.filter(result => !result.isSuccess).length, results })
            }
        })
    }
}
