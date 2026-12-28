import assert from "node:assert/strict"
import { test } from "node:test"
import * as api from "mfront"

test("applications can use core utilities and React together through mfront", () => {
    const { name } = api.ObjectUtil.withDefaults({}, { name: "studentName" })
    const label = api.createElement("label", null, api.StringUtil.toHumanReadable(name))
    assert.equal(label.props.children, "Student Name")
    assert.ok(new api.MFrontException("Invalid field") instanceof Error)
})

test("the public runtime surface is explicit", () => {
    const expected = [
        "MFrontConst", "MConfigDefault", "ENV_KEY", "envValue", "envAppConfig", "UIFragment", "uiCloneElement",
        "MFrontException", "ObjectUtil", "StringUtil", "createStore", "AxiosHTTPClient", "AbstractHTTPClient", "createHTTPClient", "createEnv", "env", "EnvKey",
        "MAdapter", "DefaultAdapter", "registerAdapter", "MFrontAdapterProvider", "useMFrontAdapter", "useHTTPClient", "useViewHTTPClient", "useLoadingCount",
        "MFront", "useAppContext", "MRoute", "useRouteRequest", "useRouteNav", "useRouteHandle",
        "_t", "loadTranslation", "changeLanguage", "activeLanguage", "useI18n",
        "browserStorage", "useBrowserStorage", "useNavigation",
        "Fragment", "Suspense", "lazy", "forwardRef", "cloneElement", "createElement", "createContext", "createRef",
        "useState", "useEffect", "useCallback", "useMemo", "useRef", "useContext", "useReducer", "useId",
        "useImperativeHandle", "useLayoutEffect", "useTransition", "useDeferredValue", "useSyncExternalStore",
        "useOptimistic", "useActionState",
    ]
    assert.deepEqual(Object.keys(api).sort(), expected.sort())
})
