import type { HTTPError, HTTPFailure, HTTPHeaders, HTTPProgress, HTTPRequest, HTTPResult, PreparedHTTPRequest, RawHTTPResponse } from "mfront-core"
import { AbstractHTTPClient, type HTTPClientOptions } from "./abstract-http-client.ts"
import { prepareRequest } from "./request.ts"
import { describeDownload, saveInBrowser } from "./download.ts"
import { axiosAdapter, isAxiosError, isCancel, type AxiosProgressEvent } from "mfront-runtime/axios"

function failure(error: HTTPError, response?: RawHTTPResponse): HTTPFailure<never> {
    return { kind: "error", isSuccess: false, statusCode: response?.statusCode ?? 0, headers: response?.headers ?? {}, raw: response?.body, error }
}

function cancelled(): HTTPFailure<never> {
    return failure({ type: "cancelled", message: "Request cancelled" })
}

function progressHandler(callback?: (progress: HTTPProgress) => void) {
    if (!callback) {
        return undefined
    }
    return ({ loaded, total }: AxiosProgressEvent) => {
        const percent = total && total > 0 ? Math.min(100, loaded / total * 100) : undefined
        callback({ loaded, total, percent })
    }
}

function normalizeHeaders(headers: object): HTTPHeaders {
    const entries = Object.entries(headers)
        .filter(([, value]) => value != null)
        .map(([key, value]) => [key.toLowerCase(), Array.isArray(value) ? value.join(", ") : String(value)])
    return Object.fromEntries(entries)
}

function axiosFailure(cause: unknown): RawHTTPResponse {
    const error: HTTPError = { type: "unknown", message: "HTTP request failed", cause }
    if (isCancel(cause)) {
        error.type = "cancelled"
        error.message = "Request cancelled"
    } else if (isAxiosError(cause)) {
        error.message = cause.message
        if (cause.code === "ETIMEDOUT") {
            error.type = "timeout"
        } else if (cause.response) {
            error.type = "http"
            return { statusCode: cause.response.status, headers: normalizeHeaders(cause.response.headers), body: cause.response.data, error }
        } else if (cause.request || cause.code === "ERR_NETWORK") {
            error.type = "network"
        }
    }
    return { statusCode: 0, headers: {}, body: undefined, error }
}

async function sendAxiosRequest(request: PreparedHTTPRequest): Promise<RawHTTPResponse> {
    const { responseType } = request
    const binary = responseType === "arraybuffer" || responseType === "blob"
    try {
        const response = await axiosAdapter.request<unknown>({
            url: request.url,
            baseURL: request.baseURL,
            method: request.method,
            headers: request.headers,
            params: request.params,
            data: request.body,
            timeout: request.timeout,
            signal: request.signal,
            responseType: binary ? "arraybuffer" : responseType === "json" ? "text" : responseType,
            onUploadProgress: progressHandler(request.onUploadProgress),
            onDownloadProgress: progressHandler(request.onDownloadProgress),
        })

        const statusCode = response.status
        const headers = normalizeHeaders(response.headers)
        const result: RawHTTPResponse = { statusCode, headers, body: response.data }
        if (statusCode < 200 || statusCode >= 300) {
            result.error = { type: "http", message: response.statusText || "HTTP " + statusCode }
        }

        if (binary && ArrayBuffer.isView(result.body)) {
            const { buffer, byteOffset, byteLength } = result.body
            result.body = new Uint8Array(buffer, byteOffset, byteLength).slice().buffer
        }
        if (responseType === "blob" && result.body instanceof ArrayBuffer) {
            result.body = new Blob([result.body], { type: headers["content-type"] })
        }
        if (responseType === "json" && typeof result.body === "string" && result.body.length > 0) {
            try {
                result.body = JSON.parse(result.body)
            } catch (cause) {
                result.error ??= { type: "serialization", message: "Invalid JSON response", cause }
            }
        }
        return result
    } catch (cause) {
        return axiosFailure(cause)
    }
}

export class AxiosHTTPClient extends AbstractHTTPClient {
    private readonly interceptors
    private readonly observers

    constructor(options: HTTPClientOptions = {}) {
        super(options)
        this.interceptors = [...(options.interceptors ?? [])]
        this.observers = [...this.interceptors].reverse()
    }

    protected send(request: PreparedHTTPRequest): Promise<RawHTTPResponse> {
        return sendAxiosRequest(request)
    }

    private async execute(url: string, input: HTTPRequest): Promise<HTTPResult> {
        const { signal } = input
        const { processor, saveDownload = saveInBrowser } = this.options
        if (signal?.aborted) {
            return cancelled()
        }
        let response: RawHTTPResponse | undefined
        let stage: HTTPError["type"] = "serialization"
        try {
            const request = processor?.prepare ? await processor.prepare(url, input) : input
            if (signal?.aborted) {
                return cancelled()
            }
            let prepared = prepareRequest(url, { ...request, signal }, this.options)
            stage = "interceptor"
            for (const interceptor of this.interceptors) {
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
                                this.report(cause)
                            }
                        }
                    }
                }
            }
            stage = "network"
            response = await this.send(prepared)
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

    async request<TData = unknown, TMeta = unknown>(url: string, input: HTTPRequest = {}): Promise<HTTPResult<TData, TMeta>> {
        const visible = input.showLoader !== false
        if (visible) {
            this.changeLoading(1)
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
                } catch (cause) {
                    this.report(cause)
                }
            }
            if (input.signal?.aborted && result.kind !== "download") {
                return cancelled()
            }
            return result as HTTPResult<TData, TMeta>
        } finally {
            if (visible) {
                this.changeLoading(-1)
            }
        }
    }

}
