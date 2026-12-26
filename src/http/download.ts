import type { HTTPDownload, HTTPTransportResponse } from "mfront-core"

export type SaveDownload = (blob: Blob, file: HTTPDownload) => void | Promise<void>

export function saveInBrowser(blob: Blob, file: HTTPDownload): void {
    const link = document.createElement("a")
    const url = URL.createObjectURL(blob)
    try {
        link.href = url
        link.download = file.name
        document.body.appendChild(link)
        link.click()
    } finally {
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
}

function decode(value: string): string {
    try {
        return decodeURIComponent(value)
    } catch {
        return value
    }
}

function filename(url: string, disposition: string, preferred?: string): string {
    const encoded = /filename\*\s*=\s*UTF-8'[^']*'([^;]+)/i.exec(disposition)?.[1]
    const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]*))/i.exec(disposition)
    const path = url.split(/[?#]/)[0].split("/").pop()
    const name = preferred || (encoded && decode(encoded.trim())) || plain?.[1] || plain?.[2] || decode(path ?? "")
    return name.split(/[\\/]/).pop()?.replace(/[\x00-\x1f<>:"|?*]/g, "_").trim().replace(/[. ]+$/, "") || "download"
}

export function describeDownload(url: string, response: HTTPTransportResponse, preferred?: string): HTTPDownload | undefined {
    const { body, headers, statusCode, error } = response
    if (!(body instanceof Blob)) {
        return undefined
    }
    const disposition = headers["content-disposition"] ?? ""
    const contentType = headers["content-type"] || body.type
    const json = /[/+]json(?:;|$)/i.test(contentType)
    if (error || statusCode < 200 || statusCode >= 300 || statusCode === 204 || (json && !/^attachment\b/i.test(disposition))) {
        return undefined
    }
    return { name: filename(url, disposition, preferred), size: body.size, contentType }
}
