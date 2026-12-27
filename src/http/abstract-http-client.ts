import type { HTTPBatchOptions, HTTPCallbacks, HTTPClient, HTTPDownloadItem, HTTPHeaders, HTTPInterceptor, HTTPProcessor, HTTPRequest, HTTPResult, HTTPTask } from "mfront-core"
import type { SaveDownload } from "./download.ts"

export interface HTTPClientOptions {
    baseURL?: string
    headers?: HTTPHeaders
    timeout?: number
    processor?: HTTPProcessor
    interceptors?: readonly HTTPInterceptor[]
    saveDownload?: SaveDownload
    onLoadingChange?: (loading: boolean, count: number) => void
    onCallbackError?: (cause: unknown) => void
}

export abstract class AbstractHTTPClient implements HTTPClient {
    protected readonly options: HTTPClientOptions
    private loading = 0

    constructor(options: HTTPClientOptions = {}) {
        this.options = options
    }

    abstract request<TData = unknown, TMeta = unknown>(url: string, input?: HTTPRequest): Promise<HTTPResult<TData, TMeta>>

    protected report(cause: unknown) {
        try {
            if (this.options.onCallbackError) {
                this.options.onCallbackError(cause)
            } else {
                console.error(cause)
            }
        } catch (error) {
            console.error(error)
        }
    }

    protected changeLoading(delta: number) {
        this.loading += delta
        try {
            this.options.onLoadingChange?.(this.loading > 0, this.loading)
        } catch (cause) {
            this.report(cause)
        }
    }

    private task(run: (signal: AbortSignal) => Promise<void>, finish?: () => void | Promise<void>, external?: AbortSignal): HTTPTask {
        const controller = new AbortController()
        const signal = external ? AbortSignal.any([external, controller.signal]) : controller.signal
        let pending = true
        let wasCancelled = false
        void run(signal).catch(cause => this.report(cause)).finally(async () => {
            pending = false
            wasCancelled = signal.aborted
            await finish?.()
        }).catch(cause => this.report(cause))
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

    call<TData = unknown, TMeta = unknown>(url: string, input: HTTPRequest & HTTPCallbacks<TData, TMeta> = {}): HTTPTask {
        const { onStart, onSuccess, onError, onDownload, onCancel, onFinally, ...settings } = input
        return this.task(async signal => {
            if (onStart && !signal.aborted) {
                await onStart()
            }
            const result = await this.request<TData, TMeta>(url, { ...settings, signal })
            if (signal.aborted || (result.kind === "error" && result.error.type === "cancelled")) {
                await onCancel?.()
            } else if (result.kind === "error") {
                if (onError) {
                    await onError(result.error, result)
                } else {
                    this.report(new Error(result.error.message))
                }
            } else if (result.kind === "download") {
                await onDownload?.(result.file, result)
            } else {
                await onSuccess?.(result.data, result)
            }
        }, onFinally, input.signal)
    }

    download(files: readonly HTTPDownloadItem[], batch: HTTPBatchOptions = {}): HTTPTask {
        const concurrency = batch.concurrency ?? 3
        if (!Number.isSafeInteger(concurrency) || concurrency < 1) {
            throw new RangeError("Concurrency must be a positive integer")
        }
        return this.task(async signal => {
            const results: HTTPResult[] = []
            let index = 0
            let completed = 0
            const visible = batch.showLoader !== false && files.some(item => typeof item === "string" || item.showLoader !== false)
            const worker = async () => {
                while (!signal.aborted && index < files.length) {
                    const position = index++
                    const item = files[position]
                    const settings = typeof item === "string" ? { url: item } : item
                    const { url, filename, ...input } = settings
                    const combined = input.signal ? AbortSignal.any([signal, input.signal]) : signal
                    results[position] = await this.request(url, {
                        ...input, signal: combined, download: filename || true, showLoader: false,
                    })
                    completed++
                    if (!signal.aborted) {
                        try {
                            await batch.onProgress?.({ completed, total: files.length, percent: completed / files.length * 100 })
                        } catch (cause) {
                            this.report(cause)
                        }
                    }
                }
            }
            if (visible) {
                this.changeLoading(1)
            }
            try {
                await Promise.all(Array.from({ length: Math.min(files.length, concurrency) }, worker))
            } finally {
                if (visible) {
                    this.changeLoading(-1)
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

}
