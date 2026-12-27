import type { HTTPClient } from "mfront-core"
import { AxiosHTTPClient } from "./axios-http-client.ts"
import type { HTTPClientOptions } from "./abstract-http-client.ts"

export type { HTTPClientOptions } from "./abstract-http-client.ts"

export function createHTTPClient(options: HTTPClientOptions = {}): HTTPClient {
    return new AxiosHTTPClient(options)
}

/*
// tag::http-examples[]
import { createHTTPClient } from "mfront"

type Student = { id: number; name: string }

function studentService(baseURL: string, setLoading: (active: boolean) => void) {
    const http = createHTTPClient({ baseURL, timeout: 15000, onLoadingChange: setLoading })

    function search(search: string, render: (rows: Student[]) => void) {
        return http.call<Student[]>("/students", {
            params: { search, page: 1, "per-page": 25 },
            showLoader: false,
            onSuccess: render,
        })
    }

    function save(student: Student) {
        return http.request<Student>("/students/save", { json: student })
    }

    function upload(id: number, documents: File[]) {
        return http.request("/documents", { data: { id, documents } })
    }

    function reports() {
        return http.download(["/attendance", "/fees"], { concurrency: 2 })
    }

    return { search, save, upload, reports }
}
// end::http-examples[]
*/
