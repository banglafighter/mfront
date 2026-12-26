# mfront

MFront application lifecycle, configuration, localization, plugin registration and public APIs.

Keep reviews read-only unless the user asks for changes. Preserve unrelated edits. Do not publish, commit or run setup scripts without authorization.

Use the shared mfront-config TypeScript presets and pnpm catalog from the mfront-dev workspace. Declare direct dependencies in this package. Keep conditions and parameter lists on one line and use braces for control statements.

Use pnpm typecheck and pnpm test from this directory. pnpm build generates dist/. Do not edit generated output.

Applications import MFront APIs from `mfront` and UI components from `mfront-ui`. Internal packages import directly from the package that owns each API. Keep dependencies acyclic. Add new public non-component exports explicitly in `mfront/src/exports` and update the consumer tests.
