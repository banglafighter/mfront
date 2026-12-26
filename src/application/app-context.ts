import { MFrontException, type MConfig } from "mfront-core"
import { createContext, useContext } from "mfront-runtime"
import { useLoadingCount } from "./adapter-provider.ts"

export interface AppContext {
    readonly config: Readonly<MConfig>
    readonly staticConfig?: Readonly<object>
    readonly loadingCount: number
}

export const ApplicationContext = createContext<Omit<AppContext, "loadingCount"> | null>(null)

export function useAppContext(): AppContext
export function useAppContext<T>(select: (context: AppContext) => T): T
export function useAppContext<T>(select?: (context: AppContext) => T): AppContext | T {
    const app = useContext(ApplicationContext)
    const loadingCount = useLoadingCount()
    if (!app) {
        throw new MFrontException("Application context requires MFront.boot()")
    }
    const context = { ...app, loadingCount }
    return select ? select(context) : context
}
