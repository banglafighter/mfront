# mfront

Public application APIs for MFront. Import environment settings from `mfront` in application code.

```ts
import { env, ENV_KEY } from "mfront"

const apiBaseUrl = env.string(ENV_KEY.API_BASE_URL, "/")
```

[Application configuration and environment values](docs/config.adoc)

## Workspace development

Use Node.js 24 or later and pnpm 12.4.2. After checking out the workspace libraries, run `pnpm install` at the workspace root. Run the following commands from this package directory.

| Command | Purpose |
| --- | --- |
| `pnpm typecheck` | Check TypeScript without emitting files. |
| `pnpm build` | Compile source and declarations into `dist/`. |
| `pnpm test` | Run tests discovered by the Node.js test runner. |
| `pnpm pack` | Build through `prepack` and create a local package archive. |

Workspace imports resolve to `src/index.ts`. The pnpm archive uses `dist/index.js` and `dist/index.d.ts`. The TypeScript configuration extends the shared preset from `mfront-config`.

## Releases

The `version:alpha`, `version:beta` and `version:release` scripts change the package version without creating a Git tag. The corresponding `publish:alpha`, `publish:beta` and `publish:release` scripts publish to the `alpha`, `beta` and `latest` npm tags.

## License

[Apache-2.0](LICENSE)
