import { DefaultAdapter, MFront, MRoute, useAppContext, useBrowserStorage, useNavigation } from "mfront"

function checkApplication(root: HTMLElement, route: MRoute) {
    const config = { currency: "BDT", defaultTitle: "Starter" }
    const staticConfig = { menus: ["Home"] }
    const app = MFront.boot({ viewHolder: root, registry: { config, staticConfig, route, adapter: new DefaultAdapter() } })
    const state = app.context.get()
    const currency: string = state.config.currency
    state.setConfig({ currency: "USD" })
    state.setStaticConfig({ menus: ["About"] })
    // @ts-expect-error Currency must remain a string.
    state.setConfig({ currency: 123 })
    // @ts-expect-error Menu entries must remain strings.
    state.setStaticConfig({ menus: [false] })
    const view = useAppContext<typeof config, typeof staticConfig>()
    const menu: string | undefined = view.staticConfig?.menus[0]
    const loading: number = useAppContext(context => context.loadingCount)
    const language: string | null = useBrowserStorage().get<string>("language")
    const status: "idle" | "loading" | "submitting" = useNavigation().state
}
