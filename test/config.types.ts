import type { MConfig, MAppConfig, MStaticConfig } from "mfront"

class StarterConfig implements MConfig {
    apiBaseUrl = "/api"
    currency = "BDT"
}

const starter: MAppConfig<StarterConfig> = new StarterConfig()
const currency: string = starter.currency
const breakpoint: number | undefined = starter.mobileBreakpoint

type Calculator = { decimalPlaces: number }
const calculator: MAppConfig<Calculator> = { decimalPlaces: 2 }
// @ts-expect-error One application's fields must not appear in another.
calculator.currency
// @ts-expect-error Application properties stay required.
const incomplete: MAppConfig<Calculator> = {}
// @ts-expect-error Framework fields retain their types.
const wrongUrl: MAppConfig<Calculator> = { decimalPlaces: 2, apiBaseUrl: 123 }
// @ts-expect-error Application fields cannot override the framework with an incompatible type.
const conflict: MAppConfig<{ desktopBreakpoint: string }> = { desktopBreakpoint: "wide" }

interface ExtendedConfig extends MConfig {
    branding: { title: string }
}

type SchoolConfig = ExtendedConfig & { academicSession: string }
const school: MAppConfig<SchoolConfig> = {
    branding: { title: "School" },
    academicSession: "2026",
    desktopBreakpoint: 1024,
}
const title: string = school.branding.title

function checkStatic(data: MStaticConfig<{ menus: readonly string[] }>) {
    // @ts-expect-error Top-level fields are readonly.
    data.menus = []
    // @ts-expect-error This application declares the array itself readonly.
    data.menus.push("Login")
    // @ts-expect-error The framework adds no static navigation properties.
    data.staticNav
}
