import { axiosAdapter, isAxiosError, isCancel, type AxiosProgressEvent } from "mfront-runtime/axios"
import type { HTTPError, HTTPHeaders, HTTPProgress, HTTPTransport, HTTPTransportRequest, HTTPTransportResponse } from "mfront-core"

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

function failure(cause: unknown): HTTPTransportResponse {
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

async function execute(request: HTTPTransportRequest): Promise<HTTPTransportResponse> {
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
        const result: HTTPTransportResponse = { statusCode, headers, body: response.data }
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
        return failure(cause)
    }
}

export const axiosTransport: HTTPTransport = { execute }

/*
// tag::axios-transport[]
import { axiosTransport } from "mfront"

async function loadStudents(baseURL: string) {
    const result = await axiosTransport.execute({
        baseURL,
        url: "/students",
        method: "GET",
        params: { page: 1, "per-page": 25 },
        responseType: "json",
        timeout: 15000,
    })
    if (result.error) {
        throw new Error(result.error.message)
    }
    return result.body
}
// end::axios-transport[]
*/
