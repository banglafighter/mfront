import type { HTTPFormData, HTTPHeaders, HTTPRequest, HTTPTransportRequest } from "mfront-core"

function toFormData(data: HTTPFormData): FormData {
    if (data instanceof FormData) {
        return data
    }
    const form = new FormData()
    for (const [key, field] of Object.entries(data)) {
        for (const value of Array.isArray(field) ? field : [field]) {
            if (value === undefined) {
                continue
            }
            if (value instanceof Blob) {
                form.append(key, value)
            } else {
                form.append(key, String(value))
            }
        }
    }
    return form
}

export function prepareRequest(url: string, options: HTTPRequest, defaults: { baseURL?: string; timeout?: number; headers?: HTTPHeaders }): HTTPTransportRequest {
    const { data, json, params, signal, onUploadProgress, onDownloadProgress } = options
    const hasJSON = Object.hasOwn(options, "json")
    if (hasJSON && data !== undefined) {
        throw new TypeError("Supply either json or data")
    }
    const method = options.method ?? (hasJSON || data !== undefined ? "POST" : "GET")
    if ((method === "GET" || method === "HEAD") && (hasJSON || data !== undefined)) {
        throw new TypeError(method + " requests cannot contain a body")
    }

    const headers: Record<string, string> = Object.fromEntries(
        Object.entries({ ...defaults.headers, ...options.headers }).map(([key, value]) => [key.toLowerCase(), value])
    )
    let body: string | FormData | undefined
    if (data !== undefined) {
        delete headers["content-type"]
        body = toFormData(data)
    } else if (hasJSON) {
        headers["content-type"] ??= "application/json"
        body = JSON.stringify(json)
        if (body === undefined) {
            throw new TypeError("Invalid JSON request body")
        }
    }

    return {
        url, method, params, headers, body, signal, onUploadProgress, onDownloadProgress,
        baseURL: options.baseURL ?? defaults.baseURL,
        timeout: options.timeout ?? defaults.timeout,
        responseType: options.download ? "blob" : options.responseType,
    }
}
