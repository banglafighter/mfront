import type { HTTPFormData, HTTPHeaders, HTTPParams, HTTPRequest, HTTPTransportRequest } from "mfront-core"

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

function encodeForm(form: HTTPParams | URLSearchParams): string {
    if (form instanceof URLSearchParams) {
        return form.toString()
    }
    const fields = new URLSearchParams()
    for (const [key, field] of Object.entries(form)) {
        for (const value of Array.isArray(field) ? field : [field]) {
            if (value !== undefined && value !== null) {
                fields.append(key, String(value))
            }
        }
    }
    return fields.toString()
}

export function prepareRequest(url: string, options: HTTPRequest, defaults: { baseURL?: string; timeout?: number; headers?: HTTPHeaders }): HTTPTransportRequest {
    const { data, json, text, form, params, signal, onUploadProgress, onDownloadProgress } = options
    const hasJSON = Object.hasOwn(options, "json")
    const bodies = [hasJSON, data !== undefined, text !== undefined, form !== undefined].filter(Boolean).length
    if (bodies > 1) {
        throw new TypeError("Supply only one of json, data, text or form")
    }
    const method = options.method ?? (bodies ? "POST" : "GET")
    if ((method === "GET" || method === "HEAD") && bodies) {
        throw new TypeError(method + " requests cannot contain a body")
    }

    const headers: Record<string, string> = Object.fromEntries(
        Object.entries({ ...defaults.headers, ...options.headers }).map(([key, value]) => [key.toLowerCase(), value])
    )
    let body: string | FormData | undefined
    if (data !== undefined) {
        delete headers["content-type"]
        body = toFormData(data)
    } else if (text !== undefined) {
        headers["content-type"] ??= "text/plain;charset=UTF-8"
        body = text
    } else if (form !== undefined) {
        headers["content-type"] ??= "application/x-www-form-urlencoded;charset=UTF-8"
        body = encodeForm(form)
    } else if (hasJSON) {
        headers["content-type"] ??= "application/json"
        body = JSON.stringify(json)
        if (body === undefined) {
            throw new TypeError("Invalid JSON request body")
        }
    }

    return {
        url, method, params, headers, body, signal, onUploadProgress, onDownloadProgress,
        baseURL: options.isAbsoluteUrl ? undefined : options.baseURL ?? defaults.baseURL,
        timeout: options.timeout ?? defaults.timeout,
        responseType: options.download ? "blob" : options.responseType,
    }
}
