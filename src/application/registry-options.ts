export const Platform = { web: "web", mobile: "mobile" } as const
export type UIPlatform = typeof Platform[keyof typeof Platform]

export interface MRegistryOptions {
    platform: UIPlatform
    appType?: string
}

export class MFrontConst {
    static readonly unauthorizedUrl = "/unauthorized"
}
