import { useMemo } from "mfront-runtime"
import { useLocation, useMatches, useNavigate, useParams, useSearchParams } from "mfront-runtime/browser"

export function useRouteRequest() {
    const [search] = useSearchParams()
    const queryParams = useMemo(() => Object.fromEntries(search.entries()), [search])
    return { urlParams: useParams(), queryParams, routeMeta: useMatches().at(-1) }
}

export function useRouteNav() {
    return { ...useRouteRequest(), navigate: useNavigate(), location: useLocation() }
}

export function useRouteHandle<T = unknown>(): T | null {
    return (useMatches().at(-1)?.handle as T | undefined) ?? null
}
