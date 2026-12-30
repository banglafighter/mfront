import { MFrontException } from "mfront-core"
import { createContext, useContext, useCallback, useLocation, useMatches, useMemo, useNavigate, useParams, useSearchParams, type NavigateOptions, type RouteLocation, type RouteMatch, type To } from "mfront-runtime"

type PageTitleSetter = (title: string | undefined) => void
export const PageTitleContext = createContext<PageTitleSetter>(() => {
    throw new MFrontException("Page titles require MFront.boot().")
})

function external(url: string, newTab = false, replace = false) {
    const target = new URL(url, window.location.href)
    if (target.protocol !== "https:" && target.protocol !== "http:") {
        throw new MFrontException("Only HTTP and HTTPS URLs are supported.")
    }
    if (newTab) {
        window.open(target.href, "_blank", "noopener,noreferrer")
    } else if (replace) {
        window.location.replace(target.href)
    } else {
        window.location.assign(target.href)
    }
}

export interface RouteInfo<THandle = unknown> {
    url: string
    location: RouteLocation
    urlParams: Readonly<Record<string, string | undefined>>
    queryParams: Record<string, string>
    searchParams: URLSearchParams
    routeMeta: RouteMatch | undefined
    handle: THandle | null

    navigate(to: To | number, options?: NavigateOptions): void | Promise<void>
    replace(to: To): void | Promise<void>
    external(url: string, newTab?: boolean): void
    back(): void | Promise<void>
    forward(): void | Promise<void>
    reload(): void
    setQueryParams(changes: Record<string, string | number | boolean | null>, replace?: boolean): void | Promise<void>
    setPageTitle(title: string | undefined): void
}

export function useRoute<THandle = unknown>(): RouteInfo<THandle> {
    const [searchParams] = useSearchParams()
    const urlParams = useParams()
    const queryParams = useMemo(() => Object.fromEntries(searchParams), [searchParams])
    const routeMeta = useMatches().at(-1)
    const setPageTitle = useContext(PageTitleContext)
    const location = useLocation()
    const go = useNavigate()

    const navigate = useCallback((to: To | number, options?: NavigateOptions) => {
        if (typeof to === "number") {
            return go(to)
        }
        if (typeof to === "string" && /^[a-z][a-z\d+.-]*:/i.test(to.trim())) {
            return external(to, false, options?.replace)
        }
        return go(to, options)
    }, [go])

    function setQueryParams(changes: Record<string, string | number | boolean | null>, replace = true) {
        const params = new URLSearchParams(location.search)
        for (const [key, value] of Object.entries(changes)) {
            if (value === null) {
                params.delete(key)
            } else {
                params.set(key, String(value))
            }
        }
        return go({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: replace, state: location.state })
    }

    return {
        urlParams: urlParams,
        queryParams: queryParams,
        searchParams: searchParams,
        routeMeta: routeMeta,
        setPageTitle: setPageTitle,
        handle: (routeMeta?.handle as THandle | undefined) ?? null,
        location: location,
        url: typeof window === "undefined" ? location.pathname + location.search + location.hash : window.location.href,
        navigate: navigate,
        external: (url: string, newTab = false) => external(url, newTab),
        replace: (to: To) => navigate(to, { replace: true }),
        back: () => go(-1),
        forward: () => go(1),
        reload: () => window.location.reload(),
        setQueryParams: setQueryParams,
    }
}
