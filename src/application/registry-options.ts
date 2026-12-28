export type UIPlatform = "web" | "mobile"

export interface MRegistryOptions {
    platform: UIPlatform
    appType?: string
}

export class MFrontConst {
    static readonly unauthorizedUrl = "/unauthorized"
}
