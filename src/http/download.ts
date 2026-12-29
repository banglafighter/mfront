import type { HTTPDownload, HTTPDownloadResult, RawHTTPResponse } from "mfront-core"

export type SaveDownload = (blob: Blob, file: HTTPDownload) => void | Promise<void>

function save(blob: Blob, file: HTTPDownload) {
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = file.name
    try {
        document.body.appendChild(link)
        link.click()
    } finally {
        link.remove()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    }
}

function filename(url: string, disposition: string, preferred?: string) {
    const encoded = /filename\*\s*=\s*UTF-8'[^']*'([^;]+)/i.exec(disposition)
    const plain = /filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(disposition)
    let name = preferred || encoded?.[1] || plain?.[1] || plain?.[2] || url.split(/[?#]/)[0].split("/").pop() || ""
    if (!preferred) {
        try {
            name = decodeURIComponent(name)
        } catch {
            // Some servers send literal percent signs.
        }
    }
    return name.split(/[\\/]/).pop()?.replace(/[\x00-\x1f<>:"|?*]/g, "_").trim().replace(/[. ]+$/, "") || "download"
}

export async function handleDownload(url: string, option: string | boolean, response: RawHTTPResponse, saveFile: SaveDownload = save): Promise<HTTPDownloadResult | RawHTTPResponse> {
    const { body, statusCode, headers, error } = response
    if (!(body instanceof Blob)) {
        return response
    }
    const disposition = headers["content-disposition"] ?? ""
    const contentType = headers["content-type"] || body.type
    const json = /[/+]json(?:\s*;|$)/i.test(contentType)
    const attachment = /^attachment\b/i.test(disposition)
    if (error || statusCode < 200 || statusCode >= 300 || statusCode === 204 || (json && !attachment)) {
        const text = await body.text()
        return { ...response, body: json && text ? JSON.parse(text) : text }
    }
    const name = filename(url, disposition, typeof option === "string" ? option : undefined)
    const file = { name, contentType, size: body.size }
    await saveFile(body, file)
    return { kind: "download", isSuccess: true, statusCode, headers, file }
}
