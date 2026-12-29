import { env, type MConfig } from "mfront-core"

export { createEnv, env, EnvKey, EnvKey as ENV_KEY } from "mfront-core"
export type { MConfig, MAppConfig, MStaticConfig } from "mfront-core"

export interface MConfigDefault extends MConfig {}
export class MConfigDefault {}

const appConfigKey = "__APP_CONFIG__"
const trueValues = new Set<unknown>([true, 1, "1", "true"])
const falseValues = new Set<unknown>([false, 0, "0", "false"])

function readSetting(value: unknown, fallback: unknown): unknown {
    if (value === undefined) {
        return fallback
    }
    if (typeof fallback === "number") {
        const number = typeof value === "string" && value.trim() ? Number(value) : value
        return Number.isFinite(number) ? number : fallback
    }
    if (typeof fallback === "boolean") {
        const flag = typeof value === "string" ? value.trim().toLowerCase() : value
        if (trueValues.has(flag)) {
            return true
        }
        if (falseValues.has(flag)) {
            return false
        }
        return fallback
    }
    if (typeof fallback === "string" && typeof value !== "string") {
        return fallback
    }
    return value
}

export function envValue(key: string, fallback: number): number
export function envValue(key: string, fallback: boolean): boolean
export function envValue(key: string, fallback: string): string
export function envValue(key: string, fallback?: unknown): unknown

export function envValue(key: string, fallback?: unknown): unknown {
    const value = key === appConfigKey ? env.app : env.get(key)
    if (value === undefined && Object.hasOwn(globalThis, key)) {
        return readSetting(Reflect.get(globalThis, key), fallback)
    }
    return readSetting(value, fallback)
}

export function envAppConfig(): Record<string, unknown>
export function envAppConfig(key: string, fallback: number): number
export function envAppConfig(key: string, fallback: boolean): boolean
export function envAppConfig(key: string, fallback: string): string
export function envAppConfig(key: string, fallback?: unknown): unknown
export function envAppConfig(key?: string, fallback?: unknown) {
    const value = envValue(appConfigKey)
    const config = value && typeof value === "object" && !Array.isArray(value) ? value : {}
    if (key === undefined) {
        return config
    }
    return Object.hasOwn(config, key) ? readSetting(Reflect.get(config, key), fallback) : fallback
}
