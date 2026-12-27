import { AxiosHTTPClient, registerAdapter as register } from "mfront"

// Keep simulated network responses in tests, outside the public client contract.
export function createHTTPClient({ transport, ...options } = {}) {
    const client = new AxiosHTTPClient(options)
    if (transport) {
        client.send = request => transport.execute(request)
    }
    return client
}

export function registerAdapter(options = {}) {
    const registration = register(options)
    if (options.http?.transport) {
        registration.httpClient.send = request => options.http.transport.execute(request)
    }
    return registration
}
