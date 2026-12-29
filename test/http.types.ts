import type { HTTPClient, HTTPTask, HTTPRequest, HTTPResult, HTTPProcessor } from "mfront"

type Student = { id: number; name: string }
type Draft = { name: string; accountDetails: { active: boolean } }

function submit(http: HTTPClient, draft: Draft, photo: File, documents: File[], form: FormData, controller: AbortController) {
    const task: HTTPTask = http.request<Student>("/create", {
        json: draft,
        params: { notify: false },
        onSuccess: async (student, response) => {
            const id: number = student.id
            const message: string | undefined = response.message
        },
        onError: (error, response) => {
            const field: string | undefined = response.fieldErrors?.name
            const cause: unknown = error.cause
        },
    })
    http.request("/upload", {
        data: { photo, documents, amount: 0, enabled: false },
        signal: controller.signal,
        onUploadProgress: ({ percent }) => {
            const progress: number | undefined = percent
        },
    })
    http.request("/upload", { data: form })
    http.request("/search", { params: { search: "Ali", ids: [1, 2] }, showLoader: false })
    http.request("/submit", { json: false })
    http.request("/message", { text: "Hello" })
    http.request("/fields", { form: { tag: ["one", "two"], active: false } })
    http.request("https://example.com", { isAbsoluteUrl: true, form: new URLSearchParams() })
    // @ts-expect-error Text and URL-encoded form bodies are mutually exclusive.
    http.request("/invalid", { text: "Hello", form: {} })
    const progress: Promise<HTTPResult> = http.request("/file", { download: true, onDownloadProgress: () => {}, onSuccess: undefined })
    const finish: HTTPTask = http.request("/save", { onFinally: () => {} })
    const cleanup: () => void = task.cancel
    // @ts-expect-error A request can have only one body format.
    http.request("/invalid", { json: draft, data: form })
    // @ts-expect-error A file belongs in a multipart field.
    http.request("/invalid", { params: { photo } })
    // @ts-expect-error A callback task is not a Promise.
    task.then(() => {})
}

async function read(http: HTTPClient) {
    const result: HTTPResult<Student[]> = await http.request<Student[]>("/students", {
        params: { page: 1, "per-page": 25, "sort-field": "name", "sort-order": "asc" },
    })
    if (result.kind === "data") {
        const count: number | undefined = result.pagination?.total
        const rows: Student[] = result.data
    } else if (result.kind === "error") {
        const message: string = result.error.message
        // @ts-expect-error Failed requests have no success payload.
        result.data
    }
    const details = await http.request<Student>("/student/1")
    if (details.kind === "data") {
        const student: Student = details.data
    }
    await http.request("/student/1", { method: "DELETE" })
}

function reports(http: HTTPClient) {
    http.request<{ content: string }>("/print", {
        json: { id: 1 },
        download: true,
        onDownload: file => {
            const name: string = file.name
        },
        onSuccess: result => {
            const content: string = result.content
        },
    })
    http.request(["/report", { url: "/fees", filename: "fees.pdf", params: { page: 1 } }], {
        concurrency: 2,
        onComplete: ({ results }) => {
            for (const result of results) {
                if (result.kind === "download") {
                    const filename: string = result.file.name
                }
            }
        },
    })
}

const processor: HTTPProcessor = {
    prepare(url, request) {
        if (request.json !== undefined) {
            return { ...request, data: undefined, json: { data: request.json } }
        }
        return request
    },
    process(response) {
        const { statusCode, headers, body } = response
        if (response.error || statusCode < 200 || statusCode >= 300) {
            const error = response.error ?? { type: "http" as const, message: "Request failed" }
            return { kind: "error", isSuccess: false, statusCode, headers, error, raw: body }
        }
        return { kind: "data", isSuccess: true, statusCode, headers, data: body }
    },
}

function prepare(request: HTTPRequest) {
    return processor.prepare?.("/students", request)
}

// tag::interceptors[]
import { createHTTPClient, type HTTPInterceptor } from "mfront"

function makeClient(language: string, onUnauthorized: () => void) {
    const locale: HTTPInterceptor = {
        onRequest(request) {
            return { ...request, headers: { ...request.headers, "accept-language": language } }
        },
    }
    const session: HTTPInterceptor = {
        onError(result) {
            if (result.statusCode === 401) {
                onUnauthorized()
            }
        },
    }
    return createHTTPClient({ interceptors: [locale, session] })
}
// end::interceptors[]
