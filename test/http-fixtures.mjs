import { createHTTPClient as createClient, MAdapter, registerAdapter as register } from "mfront"

export class TestAdapter extends MAdapter {
    setCentralUI() { return null }
    setSuspense() { return null }
    setUIAdapter() { return {} }
    setHTTPClient(options) { return createClient(options) }
}

export function createHTTPClient({ transport, ...options } = {}) {
    return createClient({ ...options, send: transport ? transport.execute.bind(transport) : options.send })
}

export function registerAdapter(options = {}) {
    const { transport, ...http } = options.http ?? {}
    if (transport) {
        http.send = transport.execute.bind(transport)
    }
    return register({ adapter: new TestAdapter(), ...options, http })
}
