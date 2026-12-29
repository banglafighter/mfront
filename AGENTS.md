# mfront

Keep application-facing exports in `src/index.ts`. Preserve the public import path `mfront`. Keep shared logic in `mfront-core` and external library implementations in `mfront-runtime`.

## Working rules

- Review only the requested scope. Wait for permission before editing files, changing dependencies, switching branches or running commands.
- Preserve existing changes. Keep the implementation simple and follow the original SEMS behavior when migrating a feature.
- Finalize the implementation first, then test cases, then documentation. Wait for approval before each stage.
- Do not install, build, test, commit, push or publish without explicit authorization.
- Keep conditions and parameter lists on one line. Use braces for control statements.
- Keep source in `src/`. Do not edit generated files in `dist/`.
