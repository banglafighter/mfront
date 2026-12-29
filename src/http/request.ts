import type { HTTPFormData, HTTPParams, HTTPRequest, PreparedHTTPRequest } from "mfront-core"
import type { HTTPClientOptions } from "./abstract-http-client.ts"

function multipart(fields: HTTPFormData) {
    if (fields instanceof FormData) {
        return fields
    }
    const form = new FormData()
    for (const [name, field] of Object.entries(fields)) {
        for (const value of Array.isArray(field) ? field : [field]) {
            if (value !== undefined) {
                form.append(name, value instanceof Blob ? value : String(value))
            }
        }
    }
    return form
}

function encode(fields: HTTPParams | URLSearchParams) {
    if (fields instanceof URLSearchParams) {
        return fields.toString()
    }
    const form = new URLSearchParams()
    for (const [name, field] of Object.entries(fields)) {
        for (const value of Array.isArray(field) ? field : [field]) {
            if (value != null) {
                form.append(name, String(value))
            }
        }
    }
    return form.toString()
}

export function prepareRequest(url: string, input: HTTPRequest, defaults: HTTPClientOptions): PreparedHTTPRequest {
    const { data, form, text, json, params, signal, onUploadProgress, onDownloadProgress } = input
    const formats = [data !== undefined, form !== undefined, text !== undefined, Object.hasOwn(input, "json")].filter(Boolean)
    if (formats.length > 1) {
        throw new TypeError("Choose one request body format")
    }
    const method = input.method ?? (formats.length ? "POST" : "GET")
    if (formats.length && (method === "GET" || method === "HEAD")) {
        throw new TypeError(method + " cannot include a body")
    }

    const headers: Record<string, string> = {}
    for (const source of [defaults.headers, input.headers]) {
        for (const [name, value] of Object.entries(source ?? {})) {
            headers[name.toLowerCase()] = value
        }
    }

    let body: PreparedHTTPRequest["body"]
    if (data !== undefined) {
        delete headers["content-type"]
        body = multipart(data)
    } else if (form !== undefined) {
        headers["content-type"] ??= "application/x-www-form-urlencoded;charset=UTF-8"
        body = encode(form)
    } else if (text !== undefined) {
        headers["content-type"] ??= "text/plain;charset=UTF-8"
        body = text
    } else if (formats.length) {
        headers["content-type"] ??= "application/json"
        body = JSON.stringify(json)
        if (body === undefined) {
            throw new TypeError("Invalid JSON request body")
        }
    }

    return {
        url, method, params, headers, body, signal, onUploadProgress, onDownloadProgress,
        baseURL: input.baseURL ?? (input.isAbsoluteUrl ? undefined : defaults.baseURL),
        timeout: input.timeout ?? defaults.timeout,
        responseType: input.download ? "blob" : input.responseType,
    }
}
