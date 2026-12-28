import { env, type MConfig } from "mfront-core"

export { createEnv, env, EnvKey, EnvKey as ENV_KEY } from "mfront-core"
export type { MConfig, MAppConfig, MStaticConfig } from "mfront-core"

export interface MConfigDefault extends MConfig {}
export class MConfigDefault {}

export function envValue<T = unknown>(key: string): T | undefined
export function envValue<T>(key: string, fallback: T): T
export function envValue(key: string, fallback?: unknown): unknown {
    const value = key === "__APP_CONFIG__" ? env.app : env.get(key)
    if (value !== undefined) {
        return value
    }
    if (Object.hasOwn(globalThis, key)) {
        const globalValue = Reflect.get(globalThis, key)
        if (globalValue !== undefined) {
            return globalValue
        }
    }
    return fallback
}

export function envAppConfig(): Record<string, unknown>
export function envAppConfig<T = unknown>(key: string): T | undefined
export function envAppConfig<T>(key: string, fallback: T): T
export function envAppConfig(key?: string, fallback?: unknown) {
    const config = envValue<Record<string, unknown>>("__APP_CONFIG__") ?? {}
    if (key === undefined) {
        return config
    }
    return Object.hasOwn(config, key) && config[key] !== undefined ? config[key] : fallback
}
